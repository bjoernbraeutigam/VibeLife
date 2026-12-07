// Keeps the screen on while the page is open (phones, TV browsers).
//
// The Screen Wake Lock API only exists on secure pages (HTTPS or localhost),
// but VibeLife is usually opened over plain http://<IP>:3000. There we fall
// back to a tiny silent video: while a video plays, phones keep the display
// on. Browsers only start it after a tap, so every tap retries until the
// screen is held.
//
// iOS (WebKit) is picky: it only keeps the display on for a video that has
// an audio track, is not muted and does not loop. So keep-awake.mp4 carries
// a silent audio track, we jump back before the end instead of looping, and
// on iOS the video plays unmuted (it is silent anyway).
(function () {
  let lock = null;
  let video = null;
  let enabled = true;
  let started = false;
  let requesting = false;
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS reports as a Mac

  function getVideo() {
    if (video) return video;
    video = document.createElement('video');
    video.src = '/keep-awake.mp4';
    video.muted = !isIOS;
    video.playsInline = true;
    if (!isIOS) video.setAttribute('muted', '');
    // Never reach the end: jump back instead of looping (see above).
    video.addEventListener('timeupdate', () => { if (video.currentTime > 2) video.currentTime = 0.5; });
    video.addEventListener('ended', () => { if (enabled) video.play().catch(() => {}); });
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('aria-hidden', 'true');
    video.tabIndex = -1;
    video.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1';
    document.body.appendChild(video);
    return video;
  }

  async function acquire() {
    if (!enabled || document.visibilityState !== 'visible') return;
    if ('wakeLock' in navigator) {
      if (lock || requesting) return;
      requesting = true;
      try {
        lock = await navigator.wakeLock.request('screen');
        lock.onrelease = () => { lock = null; };
        if (!enabled) { release(); return; } // switched off while the request was pending
        if (video) video.pause(); // the lock holds the screen, no need for the video
        return;
      } catch (e) {
        /* not allowed right now: use the video */
      } finally {
        requesting = false;
      }
      if (!enabled) return;
    }
    const v = getVideo();
    if (v.paused) v.play().catch(() => {});
  }

  function release() {
    if (lock) { const l = lock; lock = null; l.release().catch(() => {}); }
    if (video) video.pause();
  }

  // Turn keeping the screen on or off (e.g. a player's setting).
  function setEnabled(on) {
    enabled = !!on;
    if (enabled) acquire();
    else release();
  }

  function start() {
    if (started) return;
    started = true;
    acquire();
    document.addEventListener('visibilitychange', acquire);
    ['click', 'touchend', 'keydown'].forEach((ev) => document.addEventListener(ev, acquire, { passive: true }));
  }

  window.VLKeepAwake = {
    start,
    setEnabled,
    get enabled() { return enabled; },
    // for diagnostics: which method holds the screen
    get mode() { return lock ? 'wakelock' : video && !video.paused ? 'video' : 'none'; },
  };
})();
