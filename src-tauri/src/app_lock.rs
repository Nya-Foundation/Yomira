//! PIN lock for the app.
//!
//! The PIN is kept as a salted, stretched hash, and wrong attempts are counted
//! on disk so that restarting the app does not reset the wait. This keeps a
//! person holding the unlocked device out of the interface. It encrypts
//! nothing: the downloads and the database stay readable to anyone who can
//! read the app's files.

use std::io::Write;
use std::num::NonZeroU32;
use std::path::PathBuf;
use std::sync::Mutex;

use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use ring::pbkdf2;
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};

use crate::core::error::EhError;

static ALGORITHM: pbkdf2::Algorithm = pbkdf2::PBKDF2_HMAC_SHA256;
const ROUNDS: NonZeroU32 = NonZeroU32::new(200_000).unwrap();
const HASH_LEN: usize = 32;

const MIN_PIN: usize = 4;
const MAX_PIN: usize = 8;

/// Wrong attempts allowed before a wait, the first wait, and the longest one.
const FREE_ATTEMPTS: u32 = 5;
const FIRST_WAIT_SECS: i64 = 30;
const MAX_WAIT_SECS: i64 = 15 * 60;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Stored {
    salt: String,
    hash: String,
    /// Digits in the PIN, so the lock screen can submit on the last one.
    length: u8,
    #[serde(default)]
    failures: u32,
    /// Unix seconds of the latest wrong attempt.
    #[serde(default)]
    last_failure: i64,
}

impl Stored {
    fn new(pin: &str) -> Result<Self, EhError> {
        let mut salt = [0u8; 16];
        SystemRandom::new()
            .fill(&mut salt)
            .map_err(|_| EhError::Eh("no random source for the PIN salt".into()))?;
        let mut hash = [0u8; HASH_LEN];
        pbkdf2::derive(ALGORITHM, ROUNDS, &salt, pin.as_bytes(), &mut hash);
        Ok(Self {
            salt: BASE64.encode(salt),
            hash: BASE64.encode(hash),
            length: pin.len() as u8,
            failures: 0,
            last_failure: 0,
        })
    }

    fn matches(&self, pin: &str) -> bool {
        let (Ok(salt), Ok(hash)) = (BASE64.decode(&self.salt), BASE64.decode(&self.hash)) else {
            return false;
        };
        pbkdf2::verify(ALGORITHM, ROUNDS, &salt, pin.as_bytes(), &hash).is_ok()
    }

    /// Seconds until another attempt is accepted.
    fn wait(&self, now: i64) -> u64 {
        if self.failures < FREE_ATTEMPTS {
            return 0;
        }
        let doublings = (self.failures - FREE_ATTEMPTS).min(10);
        let wait = (FIRST_WAIT_SECS << doublings).min(MAX_WAIT_SECS);
        (self.last_failure + wait - now).max(0) as u64
    }
}

/// What the lock screen needs to draw itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LockStatus {
    /// Digits in the PIN; zero when no PIN is set.
    pub length: u8,
    pub retry_after_secs: u64,
}

/// Outcome of presenting a PIN.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Attempt {
    pub ok: bool,
    pub retry_after_secs: u64,
}

pub struct AppLock {
    path: PathBuf,
    stored: Mutex<Option<Stored>>,
}

impl AppLock {
    /// Reads `path` if it exists. An unreadable file means no lock, the same
    /// way out as clearing the app's data.
    pub fn load(path: PathBuf) -> Self {
        let stored = std::fs::read(&path)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok());
        Self {
            path,
            stored: Mutex::new(stored),
        }
    }

    pub fn status(&self) -> LockStatus {
        self.status_at(now())
    }

    fn status_at(&self, now: i64) -> LockStatus {
        match &*self.stored.lock().unwrap() {
            Some(stored) => LockStatus {
                length: stored.length,
                retry_after_secs: stored.wait(now),
            },
            None => LockStatus {
                length: 0,
                retry_after_secs: 0,
            },
        }
    }

    /// Check `pin`. With no PIN set every attempt passes.
    pub fn verify(&self, pin: &str) -> Result<Attempt, EhError> {
        self.verify_at(pin, now())
    }

    fn verify_at(&self, pin: &str, now: i64) -> Result<Attempt, EhError> {
        let mut guard = self.stored.lock().unwrap();
        let Some(stored) = guard.as_mut() else {
            return Ok(Attempt {
                ok: true,
                retry_after_secs: 0,
            });
        };
        let waiting = stored.wait(now);
        if waiting > 0 {
            return Ok(Attempt {
                ok: false,
                retry_after_secs: waiting,
            });
        }
        let ok = stored.matches(pin);
        if ok && stored.failures == 0 {
            return Ok(Attempt {
                ok,
                retry_after_secs: 0,
            });
        }
        if ok {
            stored.failures = 0;
        } else {
            stored.failures += 1;
            stored.last_failure = now;
        }
        let attempt = Attempt {
            ok,
            retry_after_secs: stored.wait(now),
        };
        write(&self.path, Some(stored))?;
        Ok(attempt)
    }

    /// Set the PIN, or change it: `current` must then be the PIN in use.
    pub fn set_pin(&self, current: &str, pin: &str) -> Result<Attempt, EhError> {
        if !(MIN_PIN..=MAX_PIN).contains(&pin.len()) || !pin.bytes().all(|b| b.is_ascii_digit()) {
            return Err(EhError::Eh(format!(
                "a PIN is {MIN_PIN} to {MAX_PIN} digits"
            )));
        }
        let attempt = self.verify(current)?;
        if attempt.ok {
            let stored = Stored::new(pin)?;
            write(&self.path, Some(&stored))?;
            *self.stored.lock().unwrap() = Some(stored);
        }
        Ok(attempt)
    }

    /// Remove the PIN, given the one in use.
    pub fn disable(&self, pin: &str) -> Result<Attempt, EhError> {
        let attempt = self.verify(pin)?;
        if attempt.ok {
            write(&self.path, None)?;
            *self.stored.lock().unwrap() = None;
        }
        Ok(attempt)
    }
}

fn now() -> i64 {
    chrono::Utc::now().timestamp()
}

fn write(path: &PathBuf, stored: Option<&Stored>) -> Result<(), EhError> {
    let Some(stored) = stored else {
        return match std::fs::remove_file(path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.into()),
            _ => Ok(()),
        };
    };
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let bytes = serde_json::to_vec(stored).map_err(|e| EhError::Eh(e.to_string()))?;
    // Through a temporary file, so a crash cannot leave half a lock behind.
    let tmp = path.with_extension("json.tmp");
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    options.open(&tmp)?.write_all(&bytes)?;
    std::fs::rename(&tmp, path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lock() -> (AppLock, PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "yomira-lock-test-{}-{}",
            std::process::id(),
            chrono::Utc::now().timestamp_nanos_opt().unwrap_or_default()
        ));
        let path = dir.join("lock.json");
        (AppLock::load(path.clone()), path)
    }

    #[test]
    fn a_pin_is_set_checked_changed_and_removed() {
        let (lock, path) = lock();
        assert_eq!(lock.status().length, 0);
        assert!(lock.verify("anything").unwrap().ok, "no PIN, no lock");

        assert!(lock.set_pin("", "1234").unwrap().ok);
        assert_eq!(lock.status().length, 4);
        assert!(!lock.verify("1235").unwrap().ok);
        assert!(lock.verify("1234").unwrap().ok);

        assert!(
            !lock.set_pin("0000", "567890").unwrap().ok,
            "needs the PIN in use"
        );
        assert!(lock.set_pin("1234", "567890").unwrap().ok);
        assert!(!lock.verify("1234").unwrap().ok);

        // What is on disk is what a restart finds, and it is not the PIN.
        let reloaded = AppLock::load(path.clone());
        assert_eq!(reloaded.status().length, 6);
        assert!(reloaded.verify("567890").unwrap().ok);
        assert!(!std::fs::read_to_string(&path).unwrap().contains("567890"));

        assert!(!lock.disable("1234").unwrap().ok);
        assert!(lock.disable("567890").unwrap().ok);
        assert_eq!(lock.status().length, 0);
        assert!(!path.exists());
    }

    #[test]
    fn a_pin_must_be_four_to_eight_digits() {
        let (lock, _) = lock();
        for pin in ["123", "123456789", "12a4", ""] {
            assert!(lock.set_pin("", pin).is_err(), "{pin:?}");
        }
        assert_eq!(lock.status().length, 0);
    }

    #[test]
    fn wrong_attempts_earn_a_growing_wait_that_survives_a_restart() {
        let (lock, path) = lock();
        lock.set_pin("", "1234").unwrap();
        let start = 1_000_000;
        for _ in 0..FREE_ATTEMPTS - 1 {
            assert_eq!(lock.verify_at("0000", start).unwrap().retry_after_secs, 0);
        }
        assert_eq!(lock.verify_at("0000", start).unwrap().retry_after_secs, 30);

        // The right PIN is refused while waiting, and the wait is on disk.
        assert!(!lock.verify_at("1234", start + 10).unwrap().ok);
        let reloaded = AppLock::load(path);
        assert_eq!(reloaded.status_at(start + 10).retry_after_secs, 20);

        // Another miss after the wait doubles it; the right PIN clears it.
        assert_eq!(
            reloaded
                .verify_at("0000", start + 30)
                .unwrap()
                .retry_after_secs,
            60
        );
        assert!(reloaded.verify_at("1234", start + 90).unwrap().ok);
        assert_eq!(
            reloaded
                .verify_at("0000", start + 91)
                .unwrap()
                .retry_after_secs,
            0
        );
    }

    #[test]
    fn the_wait_stops_growing_at_fifteen_minutes() {
        let stored = Stored {
            failures: 40,
            last_failure: 0,
            ..Stored::new("1234").unwrap()
        };
        assert_eq!(stored.wait(0), MAX_WAIT_SECS as u64);
    }
}
