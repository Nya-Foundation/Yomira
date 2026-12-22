import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getDownloadStates } from "./api";
import { useDownloadEvents } from "./use-download-events";

/** The state of every listed download by gallery id. */
export function useDownloadStates() {
  const queryClient = useQueryClient();
  useDownloadEvents(() => void queryClient.invalidateQueries({ queryKey: ["downloads", "states"] }));
  return useQuery({ queryKey: ["downloads", "states"], queryFn: getDownloadStates }).data;
}
