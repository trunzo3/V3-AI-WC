export const copyFailure = () =>
  window.matchMedia("(max-width: 767px), (pointer: coarse)").matches
    ? "Couldn't copy. Press and hold the text to copy it."
    : "Couldn't copy. The text is selected, so press Ctrl+C or Cmd+C.";
// Combined answers and admin lists may not have a single selectable source.
export async function copyText(
  text: string,
  box?: HTMLElement | null,
  show?: (message: string) => void,
) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (box && box.textContent === text && show) {
      window.getSelection()?.selectAllChildren(box);
      show(copyFailure());
      return false;
    }
    const dialog = document.createElement("dialog");
    dialog.className =
      "m-auto bg-background text-foreground rounded-lg shadow-lg p-5 max-w-lg w-[90vw] backdrop:bg-black/50";
    const field = document.createElement("textarea");
    field.className = "border rounded-md w-full p-3 h-48 my-3 text-sm";
    field.readOnly = true;
    field.value = text;
    field.setAttribute("aria-label", "Text to copy");
    const close = document.createElement("button");
    close.className = "bg-primary text-primary-foreground rounded-md py-2 px-4";
    close.textContent = "Close";
    close.onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    dialog.append(copyFailure(), field, close);
    document.body.append(dialog);
    dialog.showModal();
    field.focus();
    field.select();
    return false;
  }
}
