export const DATA_EVENT = "kcalio:updated";
export const OPEN_VIDEO_EVENT = "kcalio:open-video";
export const CLOSE_PAGE_MODALS_EVENT = "kcalio:close-page-modals";

export function notifyDataChanged() {
  window.dispatchEvent(new Event(DATA_EVENT));
}

export function openVideoModal() {
  window.dispatchEvent(new Event(OPEN_VIDEO_EVENT));
}
