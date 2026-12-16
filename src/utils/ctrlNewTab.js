const STORAGE_PREFIX = "_ctrl_tab_state_";
const STATE_TTL_MS = 2 * 60 * 1000;
const INTENT_TTL_MS = 1500;

let ctrlNewTabIntent = null;
let installed = false;

const cleanupExpiredStates = () => {
  try {
    const now = Date.now();
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) {
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || "{}");
          if (!parsed.ts || now - parsed.ts > STATE_TTL_MS) {
            localStorage.removeItem(key);
          }
        } catch {
          localStorage.removeItem(key);
        }
      }
    }
  } catch {
    // Ignore storage access errors
  }
};

const restoreCtrlTabState = () => {
  try {
    const url = new URL(window.location.href);
    const stateId = url.searchParams.get("_ctState");
    if (!stateId) return;

    const storageKey = `${STORAGE_PREFIX}${stateId}`;
    const raw = localStorage.getItem(storageKey);
    localStorage.removeItem(storageKey);

    url.searchParams.delete("_ctState");
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;

    let usr = null;
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        usr = parsed?.usr ?? null;
      } catch {
        usr = null;
      }
    }

    const nextHistoryState = {
      ...(window.history.state && typeof window.history.state === "object"
        ? window.history.state
        : {}),
      usr,
    };
    window.history.replaceState(nextHistoryState, "", cleanUrl);
  } catch {
    // Ignore restore errors
  }
};

const saveStateForNewTab = (usr) => {
  try {
    const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(
      `${STORAGE_PREFIX}${id}`,
      JSON.stringify({ usr, ts: Date.now() }),
    );
    return id;
  } catch {
    return null;
  }
};

const handleOpenInNewTab = (data, url) => {
  if (!url) return false;
  try {
    const targetUrl = new URL(String(url), window.location.origin);
    if (targetUrl.origin !== window.location.origin) {
      window.open(targetUrl.toString(), "_blank", "noopener,noreferrer");
      return true;
    }

    const usrState =
      data && typeof data === "object" && "usr" in data ? data.usr : null;
    if (usrState != null) {
      const stateId = saveStateForNewTab(usrState);
      if (stateId) {
        targetUrl.searchParams.set("_ctState", stateId);
      }
    }

    window.open(targetUrl.toString(), "_blank");
    return true;
  } catch {
    return false;
  }
};

const isNativeAnchorClick = (target) => {
  if (!target || typeof target.closest !== "function") return false;
  const anchor = target.closest("a[href]");
  if (!anchor) return false;
  const href = (anchor.getAttribute("href") || "").trim();
  return Boolean(href && href !== "#" && !href.startsWith("javascript:"));
};

export const installCtrlNewTabSupport = () => {
  if (installed || typeof window === "undefined") return;
  installed = true;

  cleanupExpiredStates();
  restoreCtrlTabState();

  const originalPushState = window.history.pushState.bind(window.history);
  const originalReplaceState = window.history.replaceState.bind(window.history);

  window.history.pushState = function patchedPushState(data, unused, url) {
    if (
      ctrlNewTabIntent &&
      Date.now() <= ctrlNewTabIntent.expiresAt &&
      url
    ) {
      ctrlNewTabIntent = null;
      if (handleOpenInNewTab(data, url)) {
        return;
      }
    }
    return originalPushState(data, unused, url);
  };

  window.history.replaceState = function patchedReplaceState(data, unused, url) {
    if (
      ctrlNewTabIntent &&
      Date.now() <= ctrlNewTabIntent.expiresAt &&
      url
    ) {
      try {
        const nextUrl = new URL(String(url), window.location.origin);
        if (nextUrl.pathname !== window.location.pathname) {
          ctrlNewTabIntent = null;
          if (handleOpenInNewTab(data, url)) {
            return;
          }
        }
      } catch {
        // Fallback to normal replaceState
      }
    }
    return originalReplaceState(data, unused, url);
  };

  window.addEventListener(
    "click",
    (e) => {
      if (!(e.ctrlKey || e.metaKey)) {
        ctrlNewTabIntent = null;
        return;
      }
      if (isNativeAnchorClick(e.target)) {
        ctrlNewTabIntent = null;
        return;
      }
      ctrlNewTabIntent = { expiresAt: Date.now() + INTENT_TTL_MS };
    },
    true,
  );

  // Support middle-click (button === 1) on buttons/icons as well
  window.addEventListener(
    "auxclick",
    (e) => {
      if (e.button !== 1) return;
      if (isNativeAnchorClick(e.target)) return;
      const clickable = e.target?.closest?.("button, [role='button']");
      if (clickable) {
        e.preventDefault();
        ctrlNewTabIntent = { expiresAt: Date.now() + INTENT_TTL_MS };
        clickable.click();
      }
    },
    true,
  );
};
