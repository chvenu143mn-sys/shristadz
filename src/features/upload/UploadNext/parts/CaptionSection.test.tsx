import { fireEvent, render, screen } from "@testing-library/react";
import { useCallback, useRef, useState } from "react";
import { describe, expect, it } from "vitest";
import { CaptionSection } from "./CaptionSection";

const MAX_SYNC_WRITES = 10;

function Harness() {
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState<string[]>([]);
  const writes = useRef(0);
  const onHashtagsChange = useCallback((tags: string[]) => {
    writes.current += 1;
    if (writes.current > MAX_SYNC_WRITES) return;
    setHashtags(tags);
  }, []);
  return (
    <>
      <CaptionSection
        caption={caption}
        onCaptionChange={setCaption}
        hashtags={hashtags}
        onHashtagsChange={onHashtagsChange}
      />
      <span data-testid="sync-writes">{writes.current}</span>
    </>
  );
}

describe("CaptionSection hashtag sync", () => {
  it("does not keep writing back when the synced result is unchanged", () => {
    render(<Harness />);
    expect(Number(screen.getByTestId("sync-writes").textContent)).toBeLessThanOrEqual(1);
  });

  it("surfaces caption hashtags as chips", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Caption"), {
      target: { value: "testing the new glow serum #glow" },
    });
    expect(screen.getByText("#glow")).toBeInTheDocument();
    expect(Number(screen.getByTestId("sync-writes").textContent)).toBeLessThanOrEqual(2);
  });
});
