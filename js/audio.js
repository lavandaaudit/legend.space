// ============================================================
// LEGENDA SPACE — аудіо
// ОДИН голос: альбом LAVANDA SPACE MUSIC (YouTube).
// Жодних звукових ефектів — у LEGENDA є тільки музика.
// Адаптовано з AudioManager SPACE-STUDIES.
// ============================================================

const YT_CHANNEL_ID = 'UCcPrsM4AbMC5uofVu7byX-Q';          // youtube.com/@lavandaspacemusic
const YT_VIDEO_ID = '_O_j5pPFIRM';                          // перше відео каналу
const YT_UPLOADS_PLAYLIST = 'UU' + YT_CHANNEL_ID.slice(2);  // усі релізи каналу автоматично

export class AudioManager {
  constructor() {
    this.started = false;
    this.musicOn = localStorage.getItem('legenda-music-on') !== '0';
    this.musicVol = parseFloat(localStorage.getItem('legenda-music-vol') ?? '0.7');
    if (!isFinite(this.musicVol)) this.musicVol = 0.7;
    this._retryBound = false;
    this.yt = { player: null, ready: false, failed: false, requested: false };
  }

  _loadYouTube() {
    if (this.yt.requested) return;
    this.yt.requested = true;
    const mount = document.getElementById('yt-radio-mount');
    if (!mount) return;
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.onerror = () => { this.yt.failed = true; };
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      try {
        this.yt.player = new YT.Player('yt-radio-mount', {
          videoId: YT_VIDEO_ID,
          playerVars: {
            autoplay: 0, controls: 0, disablekb: 1, fs: 0,
            modestbranding: 1, playsinline: 1, rel: 0, loop: 1,
            listType: 'playlist', list: YT_UPLOADS_PLAYLIST,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              this.yt.ready = true;
              if (this.musicOn && this.started) this._ytStart();
            },
            onError: () => { this.yt.failed = true; },
          },
        });
      } catch (e) { this.yt.failed = true; }
    };
    document.head.appendChild(tag);
  }

  _applyVolume() {
    if (!this.yt.ready || !this.yt.player) return;
    try { this.yt.player.setVolume(Math.round(this.musicVol * 100 * (this.musicOn ? 1 : 0))); } catch (e) {}
  }

  _ytStart() {
    if (!this.yt.ready || this.yt.failed || !this.yt.player) return false;
    try { this._applyVolume(); this.yt.player.playVideo(); return true; } catch (e) { return false; }
  }

  // Викликається з першого кліку/клавіші гравця (жест користувача)
  startWorld() {
    this.started = true;
    if (this.musicOn) { this._loadYouTube(); this._ytStart(); }
    this._gestureRetry();
  }

  _gestureRetry() {
    if (this._retryBound) return;
    this._retryBound = true;
    const wake = () => { if (this.musicOn && this.started) this._ytStart(); };
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
  }

  setMusicVolume(v) {
    this.musicVol = Math.max(0, Math.min(1, v));
    localStorage.setItem('legenda-music-vol', String(this.musicVol));
    this._applyVolume();
  }

  toggleMusic() {
    this.musicOn = !this.musicOn;
    localStorage.setItem('legenda-music-on', this.musicOn ? '1' : '0');
    if (this.musicOn) { this.started = true; this._loadYouTube(); this._ytStart(); }
    else if (this.yt.player && this.yt.ready) { try { this.yt.player.pauseVideo(); } catch (e) {} }
    return this.musicOn;
  }
}
