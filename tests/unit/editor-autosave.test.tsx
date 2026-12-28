import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Editor } from "@tiptap/react";
import type { TiptapDoc } from "@/lib/manuscript/chapter-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

// The surrounding chrome is replaced so the test drives the real editor,
// chapter state and autosave through the props the toolbar receives.
interface ToolbarProps {
  editor: Editor | null;
  saveStatus: string;
  onToggleViewMode: () => void;
  onToggleDistractionFree: () => void;
}
let toolbar: ToolbarProps;
vi.mock("@/components/editor/EditorToolbar", () => ({
  EditorToolbar: (props: ToolbarProps) => {
    toolbar = props;
    return null;
  },
}));
vi.mock("@/components/editor/ChapterNav", () => ({ ChapterNav: () => null }));
vi.mock("@/components/editor/EditorTopBar", () => ({ EditorTopBar: () => null }));
vi.mock("@/components/editor/FindReplacePanel", () => ({
  FindReplacePanel: () => null,
}));
vi.mock("@/components/editor/LinkPopover", () => ({ LinkPopover: () => null }));
vi.mock("@/components/editor/AssistantRailToggle", () => ({
  AssistantRailToggle: () => null,
}));
vi.mock("@/components/editor/DeleteChapterDialog", () => ({
  DeleteChapterDialog: () => null,
}));
vi.mock("@/components/assistant/AssistantPanel", () => ({
  AssistantPanel: () => null,
}));

import { ManuscriptEditor } from "@/components/editor/ManuscriptEditor";

const chapter = (title: string, text: string) => [
  { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: title }] },
  { type: "paragraph", content: [{ type: "text", text }] },
];
const MANUSCRIPT: TiptapDoc = {
  type: "doc",
  content: [...chapter("One", "first body"), ...chapter("Two", "second body")],
};

let container: HTMLDivElement;
let root: Root;
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

const ok = () =>
  new Response(JSON.stringify({ ok: true, savedAt: new Date().toISOString() }));
const savedBody = (call: number) => String(fetchMock.mock.calls[call][1].body);
const lastBody = () => savedBody(fetchMock.mock.calls.length - 1);
const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const type = (text: string) =>
  act(async () => {
    toolbar.editor!.commands.insertContentAt(
      toolbar.editor!.state.doc.content.size - 1,
      text
    );
  });

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  fetchMock.mockReset().mockImplementation(async () => ok());
  vi.stubGlobal("fetch", fetchMock);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <ManuscriptEditor
        tiptapJson={MANUSCRIPT}
        projectId="p1"
        projectTitle="Book"
        userId="u1"
        initialWritingStats={null}
        initialStoryBible={null}
      />
    );
  });
  await advance(10);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await vi.runOnlyPendingTimersAsync();
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("manuscript autosave", () => {
  it("posts the edited text, not the document the editor mounted with", async () => {
    await type(" EDIT-A");
    await advance(1_500);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(lastBody()).toContain("EDIT-A");
    expect(lastBody()).toContain("second body");
    expect(toolbar.saveStatus).toBe("saved");
  });

  it("keeps edits made while a save that fails is in flight", async () => {
    let fail!: (err: Error) => void;
    fetchMock.mockImplementationOnce(
      () => new Promise((_, reject) => (fail = reject))
    );
    await type(" EDIT-A");
    await advance(1_500);
    await type(" EDIT-B");
    await act(async () => fail(new Error("offline")));
    await advance(10_000);

    expect(toolbar.saveStatus).toBe("saved");
    expect(lastBody()).toContain("EDIT-B");
  });

  it("keeps every chapter when distraction-free is toggled in full-book view", async () => {
    await act(async () => toolbar.onToggleViewMode());
    await act(async () => toolbar.onToggleDistractionFree());
    await advance(10);
    await type(" EDIT-A");
    await advance(1_500);

    expect(lastBody()).toContain("EDIT-A");
    expect(lastBody()).toContain("first body");
    expect(lastBody()).toContain("second body");
  });
});
