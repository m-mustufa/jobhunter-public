import { Job } from "@/lib/types";

export function needsLinkedInDescription(job: Job): boolean {
  return (
    job.source === "LinkedIn" &&
    /^linkedin-\d+$/.test(job.id) &&
    job.description.includes("full description will be loaded before tailoring")
  );
}

// Career-site listings arrive without their description (it is large); it is
// fetched when the job is opened or tailored.
export function needsFreeDescription(job: Job): boolean {
  return !job.description && job.id.startsWith("free-");
}
