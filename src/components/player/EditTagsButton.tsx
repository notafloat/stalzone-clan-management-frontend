"use client";

import { useState } from "react";
import { TagDialog } from "@/components/members/TagDialog";

/** Only ever rendered for officers and above. */
export function EditTagsButton(props: {
  name: string;
  tags: string[];
  known: string[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        data-edit-tags
        onClick={() => setIsOpen(true)}
        className="h-6.5 cursor-pointer rounded-sm border border-dashed border-edge-213 bg-transparent px-2.25 text-[13px] text-muted hover:border-ink hover:text-ink"
      >
        {props.tags.length > 0 ? "Изменить" : "+ Пометка"}
      </button>
      {isOpen && <TagDialog {...props} onClose={() => setIsOpen(false)} />}
    </>
  );
}
