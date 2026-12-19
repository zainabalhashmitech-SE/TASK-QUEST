import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import taskQuestCss from "@/taskquest/taskquest.css?url";
import taskQuestMarkup from "@/taskquest/template.html?raw";

// TASK QUEST itself is plain HTML/CSS/JavaScript (src/taskquest). This route only
// places its markup on the page and starts the vanilla app in the browser.
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TASK QUEST — Turn Your Tasks Into Achievements!" },
      {
        name: "description",
        content:
          "A gamified task manager for students: track deadlines, complete tasks, earn XP, level up and unlock achievements.",
      },
      { property: "og:title", content: "TASK QUEST — Turn Your Tasks Into Achievements!" },
      {
        property: "og:description",
        content: "Organize coursework, beat deadlines and level up with XP and achievement badges.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "stylesheet", href: taskQuestCss }],
  }),
  component: Index,
});

function Index() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let destroy: (() => void) | undefined;
    let cancelled = false;
    void import("@/taskquest/app.js").then(({ initTaskQuest }) => {
      if (cancelled || !hostRef.current) return;
      destroy = initTaskQuest(hostRef.current);
    });
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, []);

  return <div ref={hostRef} dangerouslySetInnerHTML={{ __html: taskQuestMarkup }} />;
}
