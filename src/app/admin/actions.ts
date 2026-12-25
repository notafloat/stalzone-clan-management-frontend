"use server";

import { parseAccessChanges } from "@/lib/members/access";
import { writeAccess } from "@/lib/members/access-store";
import { getEditorContext, getManagerContext } from "@/lib/members/roster";
import {
  parseAbsenceRules,
  parseKvRules,
  parseTemplates,
} from "@/lib/settings/settings";
import {
  getTemplateSettings,
  saveAbsenceRules,
  saveKvRules,
  saveTemplateSettings,
} from "@/lib/settings/store";
import { applyTemplate, parseLineup } from "@/lib/squads/lineup";
import { getLineup, writeLineup } from "@/lib/squads/store";

const ADMIN_PATH = "/admin";

/** These are callable by anyone who can reach the site, so each one checks the access live. */
export async function updateAbsenceRules(value: unknown) {
  const editor = await getEditorContext(ADMIN_PATH, "settings");
  const rules = parseAbsenceRules(value);
  if (!editor || !rules) return false;
  await saveAbsenceRules(editor.db, rules, editor.name);
  return true;
}

export async function updateKvRules(value: unknown) {
  const editor = await getEditorContext(ADMIN_PATH, "settings");
  const rules = parseKvRules(value);
  if (!editor || !rules) return false;
  await saveKvRules(editor.db, rules, editor.name);
  return true;
}

export async function updateTemplates(value: unknown) {
  const editor = await getEditorContext(ADMIN_PATH, "settings");
  const templates = parseTemplates(value);
  if (!editor || !templates) return false;
  await saveTemplateSettings(editor.db, templates, editor.name);
  return true;
}

export async function applyTemplateToLineup(templateId: unknown) {
  const editor = await getEditorContext(ADMIN_PATH, "squads");
  if (!editor) return false;
  const { templates } = await getTemplateSettings();
  const template = templates.find(({ id }) => id === templateId);
  if (!template) return false;
  const { lineup, version } = await getLineup(editor.db);
  // Checked like a lineup from the browser: one that can't be read back would be lost.
  const next = parseLineup(applyTemplate(lineup, template));
  if (!next) return false;
  const saved = await writeLineup(editor.db, next, version, editor.name);
  return saved !== null;
}

/** Only the leader and colonels decide what others may do. */
export async function updateAccess(value: unknown) {
  const manager = await getManagerContext(ADMIN_PATH);
  const changes = parseAccessChanges(value);
  if (!manager || !changes) return false;
  return writeAccess(manager.db, changes, manager.name);
}
