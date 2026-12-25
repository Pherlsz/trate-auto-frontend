/** BoardUI React Aria popovers must remain descendants of our native top-layer dialog,
 * but use its fixed overlay host rather than its scrollable content box. */
export function boardOverlayHost(anchor:Element|null|undefined):Element|undefined {
 const dialog=anchor?.closest('dialog');
 return dialog?.querySelector('[data-board-overlay-root]')??dialog??undefined;
}
