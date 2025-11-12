// ============================================================
// Flat + VR Video Player (No 360) - player.js
// ============================================================

// const urlParams = new URLSearchParams(window.location.search);
// const videoId = urlParams.get("v") || urlParams.get("id") || "";
// const VIDEO_URL = videoId ? `/videos/${videoId}.mp4` : "";
const VIDEO_URL = "sample.mp4"
const CONFIG = {
    videoUrl: VIDEO_URL,
    isMobile: /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
        navigator.userAgent
    ),
    hideControlsDelay: 3000, // 3 ثواني
};

const DOM = {
    loading: document.getElementById("loading"),
    loadingProgress: document.getElementById("loading-progress"),

    viewer: document.getElementById("viewer"),

    video: document.getElementById("video"),
    videoLeft: document.getElementById("video-left"),
    videoRight: document.getElementById("video-right"),

    topBar: document.getElementById("top-bar"),
    modeBadge: document.getElementById("mode-badge"),
    networkInfo: document.getElementById("network-info"),
    networkSpeed: document.getElementById("network-speed"),

    controls: document.getElementById("controls"),
    progressWrapper: document.getElementById("progress-wrapper"),
    progressBar: document.getElementById("progress-bar"),
    progressBuffer: document.getElementById("progress-buffer"),
    currentTime: document.getElementById("current-time"),
    duration: document.getElementById("duration"),

    playBtn: document.getElementById("play-btn"),
    volumeBtn: document.getElementById("volume-btn"),
    backwardBtn: document.getElementById("backward-btn"),
    forwardBtn: document.getElementById("forward-btn"),
    speedBtn: document.getElementById("speed-btn"),
    vrBtn: document.getElementById("vr-btn"),
    fullscreenBtn: document.getElementById("fullscreen-btn"),

    settingsBtn: document.getElementById("settings-btn"),
    settingsPanel: document.getElementById("settings-panel"),
    closeSettings: document.getElementById("close-settings"),

    speedSlider: document.getElementById("speed-slider"),
    speedValue: document.getElementById("speed-value"),

    volumeSlider: document.getElementById("volume-slider"),
    volumeValue: document.getElementById("volume-value"),

    loopToggle: document.getElementById("loop-toggle"),

    separationSlider: document.getElementById("separation-slider"),
    separationValue: document.getElementById("separation-value"),

    brightnessSlider: document.getElementById("brightness-slider"),
    brightnessValue: document.getElementById("brightness-value"),

    contrastSlider: document.getElementById("contrast-slider"),
    contrastValue: document.getElementById("contrast-value"),

    invertToggle: document.getElementById("invert-toggle"),

    resetSettingsBtn: document.getElementById("reset-settings"),
    saveSettingsBtn: document.getElementById("save-settings"),

    speedMenu: document.getElementById("speed-menu"),
    volumePopover: document.getElementById("volume-popover"),
    volumePopoverSlider: document.getElementById("volume-popover-slider"),

    notification: document.getElementById("notification"),
};

const State = {
    isPlaying: false,
    isMuted: false,
    isVRMode: false,
    volume: 0.7,
    playbackRate: 1.0,
    loop: false,
    separation: 0,
    brightness: 100,
    contrast: 100,
    invert: false,

    duration: 0,

    isDraggingProgress: false,

    hideControlsTimeout: null,
    speedMenuVisible: false,
    volumePopoverVisible: false,

    fullscreen: false,

    progress: {
        wrap: null,
        bar: null,
        buffer: null,
        handle: null,
        tooltip: null,
    },
};

// Wake Lock لمنع إطفاء الشاشة أثناء التشغيل
const WakeLockManager = {
    sentinel: null,
    async request() {
        try {
            if ("wakeLock" in navigator && !this.sentinel) {
                this.sentinel = await navigator.wakeLock.request("screen");
                this.sentinel.addEventListener("release", () => {
                    this.sentinel = null;
                });
            }
        } catch (e) {
            console.warn("WakeLock request failed:", e);
        }
    },
    async release() {
        try {
            if (this.sentinel) {
                await this.sentinel.release();
            }
        } catch (e) {
            console.warn("WakeLock release failed:", e);
        } finally {
            this.sentinel = null;
        }
    },
};

const Utils = {
    formatTime(seconds) {
        if (isNaN(seconds) || !isFinite(seconds)) return "00:00";
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    },

    showNotification(message, ms = 2000) {
        if (!DOM.notification) return;
        DOM.notification.textContent = message;
        DOM.notification.classList.add("show");
        setTimeout(() => DOM.notification.classList.remove("show"), ms);
    },

    updateLoadingProgress(text) {
        if (DOM.loadingProgress) DOM.loadingProgress.textContent = text;
    },

    setRootVar(name, value) {
        document.documentElement.style.setProperty(name, value);
    },

    requestFullscreen(elem) {
        if (!elem) return;
        if (elem.requestFullscreen) elem.requestFullscreen();
        else if (elem.webkitRequestFullscreen) elem.webkitRequestFullscreen();
        else if (elem.mozRequestFullScreen) elem.mozRequestFullScreen();
        else if (elem.msRequestFullscreen) elem.msRequestFullscreen();
    },

    exitFullscreen() {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        else if (document.mozCancelFullScreen) document.mozCancelFullScreen();
        else if (document.msExitFullscreen) document.msExitFullscreen();
    },

    isFullscreen() {
        return (
            document.fullscreenElement ||
            document.webkitFullscreenElement ||
            document.mozFullScreenElement ||
            document.msFullscreenElement
        );
    },

    isIOS() {
        return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    },

    clamp(v, a, b) {
        return Math.max(a, Math.min(b, v));
    },

    saveSettings() {
        const payload = {
            volume: State.volume,
            playbackRate: State.playbackRate,
            loop: State.loop,
            separation: State.separation,
            brightness: State.brightness,
            contrast: State.contrast,
            invert: State.invert,
        };
        localStorage.setItem("flatvrplayer.settings", JSON.stringify(payload));
    },

    loadSettings() {
        try {
            const raw = localStorage.getItem("flatvrplayer.settings");
            if (!raw) return false;
            const p = JSON.parse(raw);
            if (typeof p.volume === "number") State.volume = p.volume;
            if (typeof p.playbackRate === "number") State.playbackRate = p.playbackRate;
            if (typeof p.loop === "boolean") State.loop = p.loop;
            if (typeof p.separation === "number") State.separation = p.separation;
            if (typeof p.brightness === "number") State.brightness = p.brightness;
            if (typeof p.contrast === "number") State.contrast = p.contrast;
            if (typeof p.invert === "boolean") State.invert = p.invert;
            return true;
        } catch (e) {
            console.warn("loadSettings error", e);
            return false;
        }
    },

    applyFilters() {
        const filter = `brightness(${State.brightness}%) contrast(${State.contrast}%) ${State.invert ? "invert(100%)" : "invert(0%)"
            }`;
        if (DOM.video) DOM.video.style.filter = filter;
        if (DOM.videoLeft) DOM.videoLeft.style.filter = filter;
        if (DOM.videoRight) DOM.videoRight.style.filter = filter;
    },

    applySeparation() {
        Utils.setRootVar("--vr-gap", `${State.separation}px`);
        if (DOM.separationValue) DOM.separationValue.textContent = `${State.separation}px`;
    },

    syncSettingsToUI() {
        if (DOM.volumeSlider) {
            DOM.volumeSlider.value = Math.round(State.volume * 100);
            if (DOM.volumeValue) DOM.volumeValue.textContent = `${Math.round(State.volume * 100)}%`;
        }
        if (DOM.volumePopoverSlider)
            DOM.volumePopoverSlider.value = Math.round(State.volume * 100);

        if (DOM.speedSlider) {
            DOM.speedSlider.value = State.playbackRate;
            if (DOM.speedValue) DOM.speedValue.textContent = `${State.playbackRate.toFixed(1)}x`;
        }

        if (DOM.loopToggle) DOM.loopToggle.checked = State.loop;

        if (DOM.brightnessSlider) {
            DOM.brightnessSlider.value = State.brightness;
            if (DOM.brightnessValue) DOM.brightnessValue.textContent = `${State.brightness}%`;
        }
        if (DOM.contrastSlider) {
            DOM.contrastSlider.value = State.contrast;
            if (DOM.contrastValue) DOM.contrastValue.textContent = `${State.contrast}%`;
        }
        if (DOM.invertToggle) DOM.invertToggle.checked = State.invert;

        if (DOM.separationSlider) {
            DOM.separationSlider.value = State.separation;
            if (DOM.separationValue) DOM.separationValue.textContent = `${State.separation}px`;
        }

        Utils.applyFilters();
        Utils.applySeparation();
    },
};

const VideoManager = {
    get master() {
        return DOM.video;
    },
    get left() {
        return DOM.videoLeft;
    },
    get right() {
        return DOM.videoRight;
    },

    init() {
        if (!this.master) {
            console.error("Video element not found");
            return;
        }

        if (!CONFIG.videoUrl) {
            Utils.updateLoadingProgress("لا يوجد معرف فيديو (v=) في الرابط.");
            return;
        }

        this.master.src = CONFIG.videoUrl;
        this.master.preload = "metadata";
        this.master.load();

        if (this.left) {
            this.left.src = CONFIG.videoUrl;
            this.left.preload = "metadata";
            this.left.load();
            this.left.muted = true;
        }
        if (this.right) {
            this.right.src = CONFIG.videoUrl;
            this.right.preload = "metadata";
            this.right.load();
            this.right.muted = true;
        }

        this.attachEvents();
    },

    attachEvents() {
        const v = this.master;
        if (!v) return;

        v.addEventListener("loadedmetadata", () => {
            State.duration = v.duration;
            if (DOM.duration) DOM.duration.textContent = Utils.formatTime(v.duration);
            this.applyInitialSettings();
            if (DOM.loading) {
                DOM.loading.classList.add("hide");
                setTimeout(() => (DOM.loading.style.display = "none"), 500);
            }
        });

        v.addEventListener("timeupdate", () => {
            if (!State.isDraggingProgress) UI.updateProgress();
            if (DOM.currentTime) DOM.currentTime.textContent = Utils.formatTime(v.currentTime);
        });

        v.addEventListener("progress", () => {
            UI.updateBuffer();
        });

        v.addEventListener("play", () => {
            State.isPlaying = true;
            UI.updatePlayButton();
            UI.showControls();
            UI.startHideControlsTimer();
            WakeLockManager.request(); // إبقاء الشاشة مستيقظة أثناء التشغيل

            if (DOM.modeBadge) {
                DOM.modeBadge.innerHTML = `<i class="fas fa-${State.isVRMode ? "vr-cardboard" : "play"}"></i><span>${State.isVRMode ? "وضع VR" : "عرض عادي"
                    }</span>`;
            }
            if (State.isVRMode) this.playVRVideos();
        });

        v.addEventListener("pause", () => {
            State.isPlaying = false;
            UI.updatePlayButton();
            this.pauseVRVideos();
            WakeLockManager.release(); // إلغاء الـ WakeLock عند الإيقاف
        });

        v.addEventListener("ended", () => {
            State.isPlaying = false;
            UI.updatePlayButton();
            this.pauseVRVideos();
            UI.showControls();
            WakeLockManager.release();
        });

        v.addEventListener("waiting", () => {
            Utils.updateLoadingProgress("جارٍ التحميل...");
            if (DOM.loading) {
                DOM.loading.style.display = "flex";
                DOM.loading.classList.remove("hide");
            }
        });

        v.addEventListener("playing", () => {
            if (DOM.loading) {
                DOM.loading.classList.add("hide");
                setTimeout(() => (DOM.loading.style.display = "none"), 500);
            }
            if (DOM.networkSpeed) DOM.networkSpeed.textContent = "تشغيل مستقر";
        });

        // إذا عاد المستخدم للتبويب والفيديو مستمر → نعيد طلب WakeLock
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible" && State.isPlaying) {
                WakeLockManager.request();
            }
        });
    },

    applyInitialSettings() {
        const v = this.master;
        if (!v) return;

        v.volume = State.volume;
        v.playbackRate = State.playbackRate;
        v.loop = State.loop;

        if (this.left) {
            this.left.volume = 0;
            this.left.playbackRate = State.playbackRate;
            this.left.loop = State.loop;
            this.left.muted = true;
        }
        if (this.right) {
            this.right.volume = 0;
            this.right.playbackRate = State.playbackRate;
            this.right.loop = State.loop;
            this.right.muted = true;
        }
    },

    togglePlay() {
        const v = this.master;
        if (!v) return;
        if (v.paused) {
            v.play().catch((e) => console.warn("Play error", e));
        } else {
            v.pause();
        }
    },

    playVRVideos() {
        if (!State.isVRMode) return;
        if (this.left) {
            this.left.currentTime = this.master.currentTime;
            this.left.playbackRate = this.master.playbackRate;
            this.left.play().catch(() => { });
        }
        if (this.right) {
            this.right.currentTime = this.master.currentTime;
            this.right.playbackRate = this.master.playbackRate;
            this.right.play().catch(() => { });
        }
    },

    pauseVRVideos() {
        if (this.left) this.left.pause();
        if (this.right) this.right.pause();
    },

    syncVRAfterSeek() {
        if (!State.isVRMode) return;
        if (this.left) this.left.currentTime = this.master.currentTime;
        if (this.right) this.right.currentTime = this.master.currentTime;
    },

    setVolume(vol) {
        State.volume = Math.min(1, Math.max(0, vol));
        if (this.master) this.master.volume = State.volume;
        Utils.syncSettingsToUI();
        UI.updateVolumeIcon();
    },

    toggleMute() {
        State.isMuted = !State.isMuted;
        const newVolume = State.isMuted ? 0 : State.volume || 0.7;
        this.setVolume(newVolume);
    },

    seekTo(seconds) {
        const v = this.master;
        if (!v || isNaN(v.duration)) return;
        v.currentTime = Math.min(Math.max(seconds, 0), v.duration);
        this.syncVRAfterSeek();
    },

    step(secondsDelta) {
        const v = this.master;
        if (!v || isNaN(v.currentTime)) return;
        this.seekTo(v.currentTime + secondsDelta);
    },

    setSpeed(rate) {
        State.playbackRate = rate;
        if (this.master) this.master.playbackRate = rate;
        if (this.left) this.left.playbackRate = rate;
        if (this.right) this.right.playbackRate = rate;
        Utils.syncSettingsToUI();
    },

    setLoop(loop) {
        State.loop = loop;
        if (this.master) this.master.loop = loop;
        if (this.left) this.left.loop = loop;
        if (this.right) this.right.loop = loop;
    },
};

const UI = {
    init() {
        if (DOM.playBtn) DOM.playBtn.addEventListener("click", () => VideoManager.togglePlay());
        if (DOM.backwardBtn) DOM.backwardBtn.addEventListener("click", () => VideoManager.step(-10));
        if (DOM.forwardBtn) DOM.forwardBtn.addEventListener("click", () => VideoManager.step(10));

        if (DOM.volumeBtn) DOM.volumeBtn.addEventListener("click", () => VideoManager.toggleMute());
        this.initVolumeControls();

        if (DOM.speedBtn) DOM.speedBtn.addEventListener("click", () => this.toggleSpeedMenu());
        this.initSpeedMenu();

        if (DOM.vrBtn) DOM.vrBtn.addEventListener("click", () => this.toggleVRMode());
        if (DOM.fullscreenBtn)
            DOM.fullscreenBtn.addEventListener("click", () => this.toggleFullscreen());

        if (DOM.settingsBtn)
            DOM.settingsBtn.addEventListener("click", () => this.showSettingsPanel());
        if (DOM.closeSettings)
            DOM.closeSettings.addEventListener("click", () => this.hideSettingsPanel());

        if (DOM.speedSlider) {
            DOM.speedSlider.addEventListener("input", (e) => {
                const val = parseFloat(e.target.value);
                VideoManager.setSpeed(val);
            });
        }

        if (DOM.volumeSlider) {
            DOM.volumeSlider.addEventListener("input", (e) => {
                const val = parseInt(e.target.value, 10) / 100;
                VideoManager.setVolume(val);
            });
        }

        if (DOM.loopToggle) {
            DOM.loopToggle.addEventListener("change", (e) =>
                VideoManager.setLoop(!!e.target.checked)
            );
        }

        if (DOM.separationSlider) {
            DOM.separationSlider.addEventListener("input", (e) => {
                State.separation = parseInt(e.target.value, 10) || 0;
                Utils.applySeparation();
            });
        }

        if (DOM.brightnessSlider) {
            DOM.brightnessSlider.addEventListener("input", (e) => {
                State.brightness = parseInt(e.target.value, 10) || 100;
                if (DOM.brightnessValue) DOM.brightnessValue.textContent = `${State.brightness}%`;
                Utils.applyFilters();
            });
        }

        if (DOM.contrastSlider) {
            DOM.contrastSlider.addEventListener("input", (e) => {
                State.contrast = parseInt(e.target.value, 10) || 100;
                if (DOM.contrastValue) DOM.contrastValue.textContent = `${State.contrast}%`;
                Utils.applyFilters();
            });
        }

        if (DOM.invertToggle) {
            DOM.invertToggle.addEventListener("change", (e) => {
                State.invert = !!e.target.checked;
                Utils.applyFilters();
            });
        }

        if (DOM.saveSettingsBtn)
            DOM.saveSettingsBtn.addEventListener("click", () => {
                Utils.saveSettings();
                Utils.showNotification("تم حفظ الإعدادات", 1500);
            });

        if (DOM.resetSettingsBtn) {
            DOM.resetSettingsBtn.addEventListener("click", () => {
                State.volume = 0.7;
                State.playbackRate = 1.0;
                State.loop = false;
                State.separation = 0;
                State.brightness = 100;
                State.contrast = 100;
                State.invert = false;
                VideoManager.applyInitialSettings();
                Utils.syncSettingsToUI();
                Utils.saveSettings();
                Utils.showNotification("تمت إعادة ضبط الإعدادات");
            });
        }

        this.initProgressBar();
        this.initAutoHideControls();
        this.initTapToToggle();

        Utils.loadSettings();
        Utils.syncSettingsToUI();

        this.updatePlayButton();
        this.updateVolumeIcon();
    },

    updatePlayButton() {
        if (!DOM.playBtn) return;
        const icon = DOM.playBtn.querySelector("i");
        if (!icon) return;
        icon.className = State.isPlaying ? "fas fa-pause" : "fas fa-play";
    },

    updateVolumeIcon() {
        if (!DOM.volumeBtn) return;
        const icon = DOM.volumeBtn.querySelector("i");
        if (!icon) return;
        const vol = State.volume;
        if (vol === 0) icon.className = "fas fa-volume-mute";
        else if (vol < 0.4) icon.className = "fas fa-volume-down";
        else icon.className = "fas fa-volume-up";
    },

    showSettingsPanel() {
        if (DOM.settingsPanel) DOM.settingsPanel.classList.add("show");
    },
    hideSettingsPanel() {
        if (DOM.settingsPanel) DOM.settingsPanel.classList.remove("show");
    },

    toggleFullscreen() {
        // في iOS Safari: ملء الشاشة على الفيديو نفسه
        if (Utils.isIOS() && VideoManager.master && VideoManager.master.webkitEnterFullscreen) {
            VideoManager.master.webkitEnterFullscreen();
            UI.showControls();
            UI.startHideControlsTimer();
            return;
        }

        if (Utils.isFullscreen()) {
            Utils.exitFullscreen();
            State.fullscreen = false;
            if (DOM.fullscreenBtn) {
                const icon = DOM.fullscreenBtn.querySelector("i");
                if (icon) icon.className = "fas fa-expand";
            }
            UI.showControls();
            UI.startHideControlsTimer();
        } else {
            Utils.requestFullscreen(DOM.viewer || document.documentElement);
            State.fullscreen = true;
            if (DOM.fullscreenBtn) {
                const icon = DOM.fullscreenBtn.querySelector("i");
                if (icon) icon.className = "fas fa-compress";
            }
            UI.showControls();
            UI.startHideControlsTimer();
        }
    },

    forceFullscreenForVR() {
        if (Utils.isIOS() && VideoManager.master && VideoManager.master.webkitEnterFullscreen) {
            VideoManager.master.webkitEnterFullscreen();
            UI.showControls();
            UI.startHideControlsTimer();
            return;
        }
        if (!Utils.isFullscreen()) {
            Utils.requestFullscreen(DOM.viewer || document.documentElement);
            UI.showControls();
            UI.startHideControlsTimer();
        }
    },

    toggleVRMode() {
        State.isVRMode = !State.isVRMode;
        document.body.classList.toggle("vr-mode", State.isVRMode);

        if (DOM.modeBadge) {
            if (State.isVRMode) {
                DOM.modeBadge.classList.add("vr-active");
                DOM.modeBadge.innerHTML =
                    '<i class="fas fa-vr-cardboard"></i><span>وضع VR</span>';
            } else {
                DOM.modeBadge.classList.remove("vr-active");
                DOM.modeBadge.innerHTML = '<i class="fas fa-desktop"></i><span>عرض عادي</span>';
            }
        }

        if (DOM.vrBtn) {
            const icon = DOM.vrBtn.querySelector("i");
            if (icon) icon.className = State.isVRMode ? "fas fa-eye" : "fas fa-vr-cardboard";
        }

        if (State.isVRMode) {
            this.forceFullscreenForVR();
            VideoManager.syncVRAfterSeek();
            if (State.isPlaying) VideoManager.playVRVideos();
        } else {
            VideoManager.pauseVRVideos();
            if (Utils.isFullscreen() && !Utils.isIOS()) {
                Utils.exitFullscreen();
            }
        }

        Utils.showNotification(State.isVRMode ? "تم تفعيل وضع VR" : "تم الخروج من وضع VR");
        this.showControls();
        this.startHideControlsTimer();
    },

    initSpeedMenu() {
        if (!DOM.speedMenu) return;
        const options = DOM.speedMenu.querySelectorAll(".speed-option");
        options.forEach((btn) => {
            btn.addEventListener("click", () => {
                const s = parseFloat(btn.dataset.speed);
                VideoManager.setSpeed(s);
                options.forEach((b) => b.classList.remove("active"));
                btn.classList.add("active");
                this.hideSpeedMenu();
            });
        });
    },

    toggleSpeedMenu() {
        if (!DOM.speedMenu) return;
        State.speedMenuVisible = !State.speedMenuVisible;
        DOM.speedMenu.classList.toggle("show", State.speedMenuVisible);
    },

    hideSpeedMenu() {
        if (!DOM.speedMenu) return;
        State.speedMenuVisible = false;
        DOM.speedMenu.classList.remove("show");
    },

    initVolumeControls() {
        if (DOM.volumePopoverSlider) {
            DOM.volumePopoverSlider.addEventListener("input", (e) => {
                const val = parseInt(e.target.value, 10) / 100;
                VideoManager.setVolume(val);
            });
        }
    },

    // ===== شريط التقدم بنفس منطق Transport الأصلي (من اليمين) =====
    initProgressBar() {
        const wrap = DOM.progressWrapper;
        const bar = DOM.progressBar;
        const buffer = DOM.progressBuffer;
        if (!wrap || !bar || !buffer) return;

        const handle = bar.querySelector(".progress-handle");
        const tooltip = document.createElement("div");
        tooltip.className = "progress-tooltip";
        wrap.appendChild(tooltip);

        State.progress = { wrap, bar, buffer, handle, tooltip };

        let dragging = false;

        const seekAt = (clientX) => {
            const v = VideoManager.master;
            if (!v || !v.duration) return;

            const rect = wrap.getBoundingClientRect();
            const x = Utils.clamp(rect.right - clientX, 0, rect.width); // من اليمين
            const pct = x / rect.width;

            v.currentTime = pct * v.duration;
            VideoManager.syncVRAfterSeek();
            this.renderProgressByPercent(pct);

            tooltip.textContent = Utils.formatTime(v.currentTime);
            tooltip.style.right = `${x}px`;
            tooltip.classList.add("show");
        };

        const hideTooltip = () => {
            tooltip.classList.remove("show");
        };

        wrap.addEventListener("pointerdown", (e) => {
            dragging = true;
            State.isDraggingProgress = true;
            wrap.classList.add("dragging");
            wrap.setPointerCapture && wrap.setPointerCapture(e.pointerId);
            seekAt(e.clientX);
        });

        wrap.addEventListener("pointermove", (e) => {
            if (!dragging) return;
            seekAt(e.clientX);
        });

        wrap.addEventListener("pointerup", (e) => {
            dragging = false;
            State.isDraggingProgress = false;
            wrap.classList.remove("dragging");
            wrap.releasePointerCapture && wrap.releasePointerCapture(e.pointerId);
            hideTooltip();
        });

        wrap.addEventListener("pointercancel", () => {
            dragging = false;
            State.isDraggingProgress = false;
            wrap.classList.remove("dragging");
            hideTooltip();
        });

        wrap.addEventListener("click", (e) => {
            seekAt(e.clientX);
            hideTooltip();
        });
    },

    renderProgressByPercent(pct) {
        const { bar, handle } = State.progress;
        if (!bar || !handle) return;
        const w = `${pct * 100}%`;
        bar.style.width = w;
        handle.style.right = w;
    },

    updateProgress() {
        const v = VideoManager.master;
        const { bar } = State.progress;
        if (!v || !v.duration || !bar || State.isDraggingProgress) return;
        const pct = v.currentTime / v.duration || 0;
        this.renderProgressByPercent(pct);
    },

    updateBuffer() {
        const v = VideoManager.master;
        const { buffer } = State.progress;
        if (!v || !v.duration || !v.buffered || !buffer) return;
        try {
            const end = v.buffered.end(v.buffered.length - 1);
            const pct = (end / v.duration) * 100;
            buffer.style.width = `${pct}%`;
        } catch { }
    },

    // ===== إخفاء/إظهار التحكمات مع الخمول (كل الأوضاع) =====
    initAutoHideControls() {
        const reset = () => {
            this.showControls();
            this.startHideControlsTimer();
        };

        ["mousemove", "touchstart", "click"].forEach((evt) => {
            document.addEventListener(evt, reset, { passive: true });
        });

        this.startHideControlsTimer();
    },

    startHideControlsTimer() {
        if (State.hideControlsTimeout) clearTimeout(State.hideControlsTimeout);
        State.hideControlsTimeout = setTimeout(() => {
            this.hideControls();
        }, CONFIG.hideControlsDelay);
    },

    showControls() {
        if (DOM.controls) DOM.controls.classList.remove("hidden");
        if (DOM.topBar) DOM.topBar.classList.remove("hidden");
    },

    hideControls() {
        if (DOM.controls) DOM.controls.classList.add("hidden");
        if (DOM.topBar) DOM.topBar.classList.add("hidden");
    },

    // الضغط على الشاشة للتشغيل/الإيقاف
    initTapToToggle() {
        if (!DOM.viewer) return;

        const handler = (e) => {
            if (
                e.target.closest("#controls") ||
                e.target.closest("#settings-panel") ||
                e.target.closest("#top-bar") ||
                e.target.tagName === "BUTTON"
            ) {
                return;
            }
            VideoManager.togglePlay();
        };

        DOM.viewer.addEventListener("click", handler);
        DOM.viewer.addEventListener("touchend", handler, { passive: true });
    },
};

window.addEventListener("DOMContentLoaded", () => {
    Utils.updateLoadingProgress("جاري تحضير الفيديو...");
    if (DOM.networkSpeed) DOM.networkSpeed.textContent = "--";

    UI.init();
    VideoManager.init();
});
