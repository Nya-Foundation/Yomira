// Portions adapted from EhViewer / Ehviewer_CN_SXJ.
// Copyright 2014-2019 Hippo Seven and upstream contributors.
// Original portions: Apache-2.0; see licenses/Apache-2.0.txt and NOTICE.
// Modified for Yomira: Rust/Tauri port, async I/O and application integration.

//! Tag dictionary: parsing and suggestion matching.
//!
//! The dictionary is EhTagTranslation's `db.text.json`: one section per
//! namespace, each mapping a tag as the site spells it (words separated by
//! spaces) to its Chinese name. Suggestion matching is a port of
//! `EhTagDatabase.suggest` from Ehviewer_CN_SXJ.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// Namespaces the dictionary is read for, in the order suggestions list them:
/// what a gallery contains before who made it, so a bare prefix is not
/// crowded out by thousands of artist and group names.
const NAMESPACES: &[&str] = &[
    "female",
    "male",
    "mixed",
    "other",
    "language",
    "parody",
    "character",
    "cosplayer",
    "group",
    "artist",
    "location",
    "reclass",
];

/// Short namespace prefixes the site's search accepts.
const SHORT_PREFIXES: &[(&str, &str)] = &[
    ("f", "female"),
    ("m", "male"),
    ("x", "mixed"),
    ("o", "other"),
    ("l", "language"),
    ("p", "parody"),
    ("c", "character"),
    ("cos", "cosplayer"),
    ("g", "group"),
    ("a", "artist"),
    ("loc", "location"),
    ("r", "reclass"),
];

/// Original suggestion cap (`total >= 40` in `searchTag`).
pub const MAX_SUGGESTIONS: usize = 40;

/// One suggestion. An empty `name` is a namespace suggestion: the query is a
/// bare prefix of a namespace and picking it inserts `namespace:`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Suggestion {
    pub namespace: &'static str,
    pub name: String,
    pub translated: String,
}

struct Tag {
    name: String,
    translated: String,
}

struct Section {
    namespace: &'static str,
    /// Sorted by name, which is what `translate` searches on.
    tags: Vec<Tag>,
}

/// In-memory tag dictionary.
pub struct TagDatabase {
    /// Commit of the translation database this copy was built from.
    version: String,
    /// In [`NAMESPACES`] order.
    sections: Vec<Section>,
}

#[derive(Deserialize)]
struct Release {
    head: Head,
    data: Vec<ReleaseSection>,
}

#[derive(Deserialize)]
struct Head {
    sha: String,
}

#[derive(Deserialize)]
struct ReleaseSection {
    namespace: String,
    data: BTreeMap<String, Translation>,
}

#[derive(Deserialize)]
struct Translation {
    name: String,
}

impl TagDatabase {
    pub fn from_json(json: &[u8]) -> Result<TagDatabase, String> {
        let mut release: Release =
            serde_json::from_slice(json).map_err(|e| format!("tag db: {e}"))?;
        let sections: Vec<Section> = NAMESPACES
            .iter()
            .filter_map(|&namespace| {
                let section = release.data.iter_mut().find(|s| s.namespace == namespace)?;
                let tags = std::mem::take(&mut section.data)
                    .into_iter()
                    .map(|(name, translation)| Tag {
                        name,
                        translated: translation.name,
                    })
                    .collect();
                Some(Section { namespace, tags })
            })
            .collect();
        if sections.iter().all(|section| section.tags.is_empty()) {
            return Err("tag db: no tags in any known namespace".to_string());
        }
        Ok(TagDatabase {
            version: release.head.sha,
            sections,
        })
    }

    pub fn version(&self) -> &str {
        &self.version
    }

    pub fn entry_count(&self) -> usize {
        self.sections.iter().map(|section| section.tags.len()).sum()
    }

    /// Chinese name of `namespace:name`. The name may join its words with
    /// spaces, as gallery pages do, or with underscores, as search terms do.
    pub fn translate(&self, namespace: &str, name: &str) -> Option<&str> {
        let name = name.replace('_', " ");
        let tags = &self
            .sections
            .iter()
            .find(|s| s.namespace == namespace)?
            .tags;
        let index = tags
            .binary_search_by(|tag| tag.name.as_str().cmp(&name))
            .ok()?;
        Some(&tags[index].translated)
    }

    /// Prefix suggestions, capped at [`MAX_SUGGESTIONS`]:
    /// * `namespace:partial` narrows to that namespace, given in full, as a
    ///   short prefix such as `f`, or as the start of its name, and matches
    ///   the tag or its translation by case-insensitive-ASCII prefix. An
    ///   empty partial lists the namespace.
    /// * a bare prefix matches tags and translations in every namespace and
    ///   first offers the namespaces it is itself a prefix of.
    /// * an underscore matches a space: the dictionary spells multi-word tags
    ///   with spaces, while a search term joins the words with underscores.
    pub fn suggest(&self, keyword: &str) -> Vec<Suggestion> {
        let keyword = keyword.trim().replace('_', " ");
        let (namespace, partial) = match keyword.split_once(':') {
            Some((namespace, partial)) => (Some(namespace), partial),
            None => (None, keyword.as_str()),
        };
        let mut out: Vec<Suggestion> = Vec::new();
        if namespace.is_none() {
            out.extend(
                NAMESPACES
                    .iter()
                    .filter(|ns| starts_with_ascii_case(ns, partial))
                    .map(|ns| Suggestion {
                        namespace: ns,
                        name: String::new(),
                        translated: String::new(),
                    }),
            );
        }
        let exact = namespace.and_then(full_namespace);
        for section in &self.sections {
            let selected = match (namespace, exact) {
                (None, _) => true,
                (Some(_), Some(full)) => section.namespace == full,
                (Some(query), None) => starts_with_ascii_case(section.namespace, query),
            };
            if !selected {
                continue;
            }
            let whole_namespace = namespace.is_some() && partial.is_empty();
            for tag in &section.tags {
                if out.len() >= MAX_SUGGESTIONS {
                    return out;
                }
                if whole_namespace
                    || starts_with_ascii_case(&tag.name, partial)
                    || starts_with_ascii_case(&tag.translated, partial)
                {
                    out.push(Suggestion {
                        namespace: section.namespace,
                        name: tag.name.clone(),
                        translated: tag.translated.clone(),
                    });
                }
            }
        }
        out
    }
}

/// The namespace a query names outright, in full or by its short prefix.
fn full_namespace(query: &str) -> Option<&'static str> {
    NAMESPACES
        .iter()
        .copied()
        .find(|ns| ns.eq_ignore_ascii_case(query))
        .or_else(|| {
            SHORT_PREFIXES
                .iter()
                .find(|(short, _)| short.eq_ignore_ascii_case(query))
                .map(|(_, full)| *full)
        })
}

fn starts_with_ascii_case(haystack: &str, needle: &str) -> bool {
    let h = haystack.as_bytes();
    let n = needle.as_bytes();
    !n.is_empty() && h.len() >= n.len() && h[..n.len()].eq_ignore_ascii_case(n)
}

#[cfg(test)]
pub(super) mod tests {
    use super::*;

    /// A release in the published shape, including the fields and the
    /// namespace-names section the parser has no use for.
    pub fn release(tags: &[(&str, &str, &str)]) -> Vec<u8> {
        let mut sections: BTreeMap<&str, serde_json::Map<String, serde_json::Value>> =
            BTreeMap::new();
        for (namespace, name, translated) in tags {
            sections.entry(namespace).or_default().insert(
                name.to_string(),
                serde_json::json!({ "name": translated, "intro": "", "links": "" }),
            );
        }
        let data: Vec<serde_json::Value> = sections
            .into_iter()
            .map(|(namespace, data)| {
                serde_json::json!({ "namespace": namespace, "count": data.len(), "data": data })
            })
            .collect();
        serde_json::to_vec(&serde_json::json!({
            "repo": "https://example.invalid/database",
            "head": { "sha": "0123456789abcdef0123456789abcdef01234567", "message": "" },
            "version": 7,
            "data": data,
        }))
        .unwrap()
    }

    fn db(tags: &[(&str, &str, &str)]) -> TagDatabase {
        TagDatabase::from_json(&release(tags)).expect("synthetic release parses")
    }

    fn names(db: &TagDatabase, keyword: &str) -> Vec<String> {
        db.suggest(keyword).into_iter().map(|s| s.name).collect()
    }

    #[test]
    fn reads_known_namespaces_and_the_source_commit() {
        let db = db(&[
            ("rows", "female", "女性"),
            ("female", "sole female", "唯一女性"),
            ("artist", "shindol", "新堂エル"),
            ("location", "beach", "沙滩"),
        ]);
        assert_eq!(db.version(), "0123456789abcdef0123456789abcdef01234567");
        // The `rows` section names the namespaces themselves; it holds no tags.
        assert_eq!(db.entry_count(), 3);
        assert_eq!(db.translate("rows", "female"), None);
    }

    #[test]
    fn translates_either_spelling_of_a_multi_word_tag() {
        let db = db(&[
            ("female", "big breasts", "巨乳"),
            ("female", "bikini", "比基尼"),
            ("male", "big breasts", "巨乳（男）"),
        ]);
        assert_eq!(db.translate("female", "big breasts"), Some("巨乳"));
        assert_eq!(db.translate("female", "big_breasts"), Some("巨乳"));
        assert_eq!(db.translate("male", "big breasts"), Some("巨乳（男）"));
        assert_eq!(db.translate("female", "big"), None);
        assert_eq!(db.translate("mixed", "big breasts"), None);
        assert_eq!(db.translate("bogus", "big breasts"), None);
    }

    #[test]
    fn suggest_is_case_insensitive_ascii_prefix() {
        let db = db(&[
            ("female", "big breasts", "巨乳"),
            ("female", "blowjob", "口交"),
            ("male", "bigs", "大数据"),
        ]);
        let hints = db.suggest("f:BIG");
        assert_eq!(hints.len(), 1);
        assert_eq!(hints[0].name, "big breasts");
        assert_eq!(hints[0].namespace, "female");
        assert_eq!(names(&db, "Blow"), ["blowjob"]);
    }

    #[test]
    fn suggest_matches_translated_prefix_for_chinese_input() {
        let db = db(&[
            ("female", "sole female", "唯一女性"),
            ("male", "sole male", "唯一男性"),
        ]);
        let hints = db.suggest("唯一");
        assert_eq!(hints.len(), 2);
        assert_eq!(hints[0].namespace, "female");
        assert_eq!(hints[1].namespace, "male");
    }

    #[test]
    fn underscore_in_the_keyword_matches_a_dictionary_space() {
        let db = db(&[
            ("character", "ai hoshino", "星野爱"),
            ("female", "sole female", "唯一女性"),
            ("other", "ai generated", "AI生成"),
        ]);
        assert_eq!(names(&db, "ai_"), ["ai generated", "ai hoshino"]);
        assert_eq!(names(&db, "ai_g"), ["ai generated"]);
        assert_eq!(names(&db, "ai g"), ["ai generated"]);
        assert_eq!(names(&db, "female:sole_f"), ["sole female"]);
        assert!(names(&db, "ai_x").is_empty());
    }

    #[test]
    fn content_namespaces_come_before_creators() {
        let db = db(&[
            ("artist", "big brother", "大哥"),
            ("group", "big bang", "大爆炸"),
            ("female", "big breasts", "巨乳"),
            ("parody", "big hero 6", "超能陆战队"),
        ]);
        assert_eq!(
            names(&db, "big"),
            ["big breasts", "big hero 6", "big bang", "big brother"]
        );
    }

    #[test]
    fn namespace_narrowing_with_short_and_full_prefixes() {
        let db = db(&[
            ("female", "yuri", "百合"),
            ("male", "yaoi", "耽美"),
            ("female", "yandere", "病娇"),
            ("mixed", "yuri", "百合（混合）"),
        ]);
        let full = db.suggest("female:y");
        assert_eq!(full.len(), 2);
        assert!(full.iter().all(|h| h.namespace == "female"));
        // A short prefix names one namespace, and an empty partial lists it.
        assert_eq!(names(&db, "m:"), ["yaoi"]);
        // Anything else narrows to the namespaces it starts.
        let partial = db.suggest("ma:y");
        assert_eq!(partial.len(), 1);
        assert_eq!(partial[0].namespace, "male");
        assert!(db.suggest(":y").is_empty());
    }

    #[test]
    fn bare_prefix_offers_the_namespaces_it_starts() {
        let db = db(&[("female", "yuri", "百合"), ("male", "yaoi", "耽美")]);
        let hints = db.suggest("fem");
        assert_eq!(hints.len(), 1);
        assert_eq!(hints[0].namespace, "female");
        assert!(hints[0].name.is_empty());
    }

    #[test]
    fn suggest_caps_at_original_limit() {
        let tags: Vec<(&str, String, String)> = (0..60)
            .map(|i| ("female", format!("tag {i:02}"), format!("标签{i:02}")))
            .collect();
        let tags: Vec<(&str, &str, &str)> = tags
            .iter()
            .map(|(ns, name, zh)| (*ns, name.as_str(), zh.as_str()))
            .collect();
        assert_eq!(db(&tags).suggest("tag_").len(), MAX_SUGGESTIONS);
    }

    #[test]
    fn suggest_ignores_empty_keyword() {
        let db = db(&[("female", "yuri", "百合")]);
        assert!(db.suggest("").is_empty());
        assert!(db.suggest("   ").is_empty());
    }

    #[test]
    fn rejects_what_is_not_a_dictionary() {
        assert!(TagDatabase::from_json(b"<html>rate limited</html>").is_err());
        assert!(TagDatabase::from_json(b"{}").is_err());
        assert!(TagDatabase::from_json(&release(&[("rows", "female", "女性")])).is_err());
    }
}
