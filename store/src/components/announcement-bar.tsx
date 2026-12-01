import type { Site } from "@/lib/types";

/** The strip above the header: text, link and colour are set in the panel (settings, marketing). */
export function AnnouncementBar({ announcement }: { announcement: NonNullable<Site["announcement"]> }) {
  const text = <span className="font-semibold">{announcement.text}</span>;

  return (
    <div className="px-4 py-2 text-center text-sm" style={{ backgroundColor: announcement.color, color: announcement.text_color }}>
      {announcement.link ? (
        <a href={announcement.link} className="underline-offset-4 hover:underline">
          {text}
        </a>
      ) : (
        text
      )}
    </div>
  );
}
