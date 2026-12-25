"use client";

import { useState } from "react";
import { TagDialog } from "@/components/members/TagDialog";
import { Icon } from "@/components/ui/Icon";
import { LABEL } from "@/components/ui/icons";
import { chip } from "@/components/ui/styles";

/** Only ever rendered for those with access to tags. */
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
        className={chip(false)}
      >
        <Icon path={LABEL} size={18} />
        {props.tags.length > 0 ? "Изменить" : "Добавить пометку"}
      </button>
      {isOpen && <TagDialog {...props} onClose={() => setIsOpen(false)} />}
    </>
  );
}
