// Music Chord Annotator App
class ChordAnnotatorApp {
    constructor() {
        this.songs = [];
        this.currentSong = null;
        this.currentView = 'songList';
        this.editingIndex = -1;
        this.chordColors = {};
        this.nextColorIndex = 0;

        this.pendingEdit = null;
        this.draggingHandle = null;
        this.splitMode = false;
        this.eraseMode = false;
        this.playMode = false;
        this.liveMode = false;
        this.liveTransposeOffset = 0;
        this.liveAutoScroll = false;
        this.liveAutoScrollSpeed = 24;
        this.liveAutoScrollTimer = 0;
        this.liveAutoScrollLastTs = 0;
        this.liveScrollCarry = 0;
        this.liveProgrammaticScroll = false;
        this.liveIgnoreScrollUntil = 0;
        this.liveUserScrolling = false;
        this.liveUserScrollTimer = 0;
        this.livePointer = null;
        this.liveFullscreen = false;
        this.downbeatMode = false;
        this.draggingSplit = null;
        this.draggingDownbeat = null;
        this.beatModeGrid = null;
        this.ignoreSplitClick = false;
        this.history = [];
        this.historyIndex = -1;
        this.lastSelectionAt = 0;
        this.ignoreAnnotationClick = false;
        this.audioContext = null;
        this.pianoVoices = [];
        this.beatMaker = typeof BeatMaker === 'function' ? new BeatMaker() : null;
        this.liveLoops = typeof LiveLoops === 'function' ? new LiveLoops() : null;
        this.soundingFillTimer = 0;

        // Evenly spaced hues so neighboring assignments stay easy to tell apart.
        this.colorPalette = [
            '#0EA5E9',
            '#F59E0B',
            '#EC4899',
            '#16A34A',
            '#6366F1',
            '#0D9488',
            '#E11D48',
            '#EA580C',
            '#2563EB',
            '#A855F7',
            '#65A30D',
            '#F43F5E',
            '#0891B2',
            '#D97706',
            '#7C3AED'
        ];
        this.highlightAlpha = { light: 0.1, dark: 0.14 };

        this.rootLetters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
        this.chordQualities = [
            '', 'm', '7', 'm7', 'M7', '6', 'm6',
            '9', 'm9', 'M9', 'add9', 'madd9', 'add11', 'add4',
            'sus2', 'sus4', 'sus', '7sus4', '9sus4',
            'dim', 'dim7', 'm7b5', 'aug',
            '5', '11', '13', 'm11', 'm13',
            '7b9', '7#9', '7b5', '7#5', 'M7#11'
        ];
        this.allChords = this.buildChordCatalog();
        this.scaleOptions = {
            major: MusicTheory.PREFERRED_MAJOR.slice(),
            minor: MusicTheory.PREFERRED_MINOR.slice()
        };
        this.scales = MusicTheory.scaleCatalog();
        this.scaleIndex = 0;
        this.scaleOctaves = 1;
        this.chordTestOpen = false;
        this.chordTestSeconds = 3;
        this.chordTestTimer = 0;
        this.chordTestCurrent = '';
        this.chordTestIgnoreCloseUntil = 0;
        this.liveScalePianoOpen = false;
        this.liveScalePianoOctaves = 1;
        this.liveScaleHighlight = -1;
        this.scaleFilters = {
            types: MusicTheory.scaleFilterButtons().filter((filter) => filter.group === 'type').map((filter) => filter.id),
            accidentals: []
        };

        this.github = {
            owner: 'mhmdcg',
            repo: 'Chord',
            path: 'songs-data.json',
            branch: 'main'
        };
        this.githubSha = null;
        this.localUpdatedAt = null;
        this.knownSongKeys = new Set();
        this.songBaselines = {};
        this.githubPushTimer = null;
        this.githubPushInFlight = false;
        this.githubPushQueued = false;
        this.syncState = 'loading';
        this.artistFilter = '';
        this.linkBusy = false;
        this.linkSheet = null;
        this.linkSemitones = 0;
        this.sheetView = false;

        this.init();
    }

    init() {
        this.loadLocalCache();
        this.setupEventListeners();
        this.populateScaleSelect();
        this.renderSongList();
        this.updateSyncBanner();
        this.refreshFromGithub();
    }

    setupEventListeners() {
        document.getElementById('newSongBtn').addEventListener('click', () => this.createNewSong());
        document.getElementById('artistFilter').addEventListener('change', (e) => {
            this.artistFilter = e.target.value;
            this.renderSongList();
        });
        document.getElementById('clearArtistFilter').addEventListener('click', () => {
            this.artistFilter = '';
            this.renderSongList();
        });
        document.getElementById('allChordsBtn').addEventListener('click', () => this.showView('allChords'));
        document.getElementById('scalesBtn').addEventListener('click', () => this.showView('scales'));
        document.getElementById('backFromScalesBtn').addEventListener('click', () => this.showView('songList'));
        document.getElementById('beatsBtn').addEventListener('click', () => this.showView('beats'));
        document.getElementById('backFromBeatsBtn').addEventListener('click', () => this.showView('songList'));
        document.getElementById('scalePrevBtn').addEventListener('click', () => this.stepScale(-1));
        document.getElementById('scaleNextBtn').addEventListener('click', () => this.stepScale(1));
        document.getElementById('scaleOneOctaveBtn').addEventListener('click', () => this.setScaleOctaves(1));
        document.getElementById('scaleTwoOctaveBtn').addEventListener('click', () => this.setScaleOctaves(2));
        document.getElementById('liveModeBtn').addEventListener('click', () => this.showView('live'));
        document.getElementById('scanChordsBtn').addEventListener('click', () => this.showView('scan'));
        document.getElementById('backFromScanBtn').addEventListener('click', () => this.showView('songList'));
        document.getElementById('scanImageInput').addEventListener('change', (e) => this.onScanImageChosen(e));
        document.getElementById('scanPasteBtn').addEventListener('click', () => this.pasteScanImage());
        document.addEventListener('paste', (e) => this.onScanPaste(e));
        document.getElementById('scanReadBtn').addEventListener('click', () => this.readScanImage());
        document.getElementById('scanSaveBtn').addEventListener('click', () => this.saveScanSong());
        document.getElementById('scanTransposeUpBtn').addEventListener('click', () => this.shiftScanChords(1));
        document.getElementById('scanTransposeDownBtn').addEventListener('click', () => this.shiftScanChords(-1));
        document.getElementById('scanResetBtn').addEventListener('click', () => this.resetScanChords());
        document.getElementById('linkImportForm').addEventListener('submit', (event) => {
            event.preventDefault();
            this.importFromLink();
        });
        document.getElementById('linkPasteBtn').addEventListener('click', (event) => {
            event.preventDefault();
            this.pasteLink();
        });
        document.getElementById('linkTransposeUpBtn').addEventListener('click', () => this.shiftLinkChords(1));
        document.getElementById('linkTransposeDownBtn').addEventListener('click', () => this.shiftLinkChords(-1));
        document.getElementById('linkResetBtn').addEventListener('click', () => this.resetLinkChords());
        document.getElementById('linkSaveBtn').addEventListener('click', () => this.saveLinkSong());
        document.getElementById('backFromAllChordsBtn').addEventListener('click', () => this.showView('songList'));
        document.getElementById('backFromLiveBtn').addEventListener('click', () => this.showView('songList'));
        document.getElementById('liveSongSelect').addEventListener('change', (e) => {
            const index = Number(e.target.value);
            if (Number.isFinite(index)) this.openLiveSong(index);
        });
        document.getElementById('liveTransposeUpBtn').addEventListener('click', () => this.transposeLiveSong(1));
        document.getElementById('liveTransposeDownBtn').addEventListener('click', () => this.transposeLiveSong(-1));
        document.getElementById('liveResetScaleBtn').addEventListener('click', () => this.resetLiveScale());
        document.getElementById('liveEasyBtn').addEventListener('click', () => this.applyEasyTranspose());
        document.getElementById('liveSaveEasyBtn').addEventListener('click', () => this.saveEasyTranspose());
        document.getElementById('liveAutoScrollBtn').addEventListener('click', () => this.toggleLiveAutoScroll());
        document.getElementById('liveScrollSpeed').addEventListener('input', (e) => {
            const speed = Number(e.target.value);
            if (Number.isFinite(speed)) this.liveAutoScrollSpeed = speed;
        });
        document.getElementById('liveFullscreenBtn').addEventListener('click', () => this.toggleLiveFullscreen());
        document.getElementById('liveHideChordsBtn').addEventListener('click', () => this.toggleLyricLayer('chords'));
        document.getElementById('livePianoBtn').addEventListener('click', () => this.openLivePiano());
        this.bindLiveScalePicker();
        document.getElementById('closeLivePianoBtn').addEventListener('click', () => this.closeLivePiano());
        document.getElementById('chordTestBtn').addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            this.startChordTest();
        });
        document.getElementById('closeChordTestBtn').addEventListener('click', (event) => {
            event.stopPropagation();
            this.stopChordTest();
        });
        document.getElementById('chordTestPopup').addEventListener('click', (event) => {
            if (event.target.id !== 'chordTestPopup') return;
            if (performance.now() < this.chordTestIgnoreCloseUntil) return;
            this.stopChordTest();
        });
        document.getElementById('chordTestSpeed').addEventListener('input', (event) => {
            const seconds = Number(event.target.value);
            if (!Number.isFinite(seconds)) return;
            this.chordTestSeconds = Math.min(10, Math.max(1, seconds));
            this.updateChordTestSpeedLabel();
            if (this.chordTestOpen) this.scheduleChordTest();
        });
        document.getElementById('livePianoPopup').addEventListener('click', (event) => {
            if (event.target.id === 'livePianoPopup') this.closeLivePiano();
        });
        document.addEventListener('fullscreenchange', () => this.syncLiveFullscreenFromBrowser());
        document.getElementById('syncSettingsBtn').addEventListener('click', () => this.toggleSyncPanel());
        document.getElementById('syncBanner').addEventListener('click', () => {
            if (this.syncState === 'needs-token') this.toggleSyncPanel();
        });
        document.getElementById('saveGithubTokenBtn').addEventListener('click', () => this.saveGithubToken());
        document.getElementById('githubTokenInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.saveGithubToken();
        });
        document.getElementById('backToListBtn').addEventListener('click', () => this.showView('songList'));
        document.getElementById('backToEditorBtn').addEventListener('click', () => this.finishAnnotation());

        document.getElementById('saveEditorBtn').addEventListener('click', () => this.saveSong());
        document.getElementById('proceedToAnnotateBtn').addEventListener('click', () => this.proceedToAnnotation());
        document.getElementById('alignLeftBtn').addEventListener('click', () => this.setTextAlign('left'));
        document.getElementById('alignRightBtn').addEventListener('click', () => this.setTextAlign('right'));

        document.getElementById('doneAnnotatingBtn').addEventListener('click', () => this.finishAnnotation());
        document.getElementById('undoBtn').addEventListener('click', () => this.undo());
        document.getElementById('redoBtn').addEventListener('click', () => this.redo());
        document.getElementById('songScale').addEventListener('change', () => this.onScaleSelectChange());
        document.getElementById('transposeUpBtn').addEventListener('click', () => this.transposeSong(1));
        document.getElementById('transposeDownBtn').addEventListener('click', () => this.transposeSong(-1));
        document.getElementById('scaleMajorBtn').addEventListener('click', () => this.setScaleMode('major'));
        document.getElementById('scaleMinorBtn').addEventListener('click', () => this.setScaleMode('minor'));
        document.getElementById('lockChordsBtn').addEventListener('click', () => this.toggleChordsLock());
        document.getElementById('splitModeBtn').addEventListener('click', () => this.toggleSplitMode());
        document.getElementById('downbeatModeBtn').addEventListener('click', () => this.toggleDownbeatMode());
        document.getElementById('equalizeDownbeatsBtn').addEventListener('click', () => this.equalizeDownbeats());
        document.getElementById('eraseSplitsBtn').addEventListener('click', () => this.toggleEraseMode());
        document.getElementById('playChordsBtn').addEventListener('click', () => this.togglePlayMode());
        document.getElementById('toggleChordsVisBtn').addEventListener('click', () => this.toggleLyricLayer('chords'));
        document.getElementById('toggleSplitsVisBtn').addEventListener('click', () => this.toggleLyricLayer('splits'));
        document.getElementById('toggleDownbeatsVisBtn').addEventListener('click', () => this.toggleLyricLayer('downbeats'));
        document.getElementById('timeTop').addEventListener('input', () => this.updateLyricsMetaPreview());
        document.getElementById('timeTop').addEventListener('change', () => this.saveSongMeta());
        document.getElementById('timeBottom').addEventListener('input', () => this.updateLyricsMetaPreview());
        document.getElementById('timeBottom').addEventListener('change', () => this.saveSongMeta());
        document.getElementById('songTempo').addEventListener('input', () => this.updateLyricsMetaPreview());
        document.getElementById('songTempo').addEventListener('change', () => this.saveSongMeta());
        document.getElementById('deleteAllChordsBtn').addEventListener('click', () => this.deleteAllChords());
        document.getElementById('exportLyricsBtn').addEventListener('click', () => this.exportLyricsImage());
        document.getElementById('exportLyricsVideoBtn').addEventListener('click', () => this.exportLyricsVideo());
        document.getElementById('videoLength').addEventListener('change', () => this.saveSongMeta());
        document.getElementById('videoLength').addEventListener('blur', () => this.saveSongMeta());
        document.getElementById('videoStill').addEventListener('change', () => this.saveSongMeta());
        document.getElementById('videoStill').addEventListener('blur', () => this.saveSongMeta());
        document.getElementById('videoEndStill').addEventListener('change', () => this.saveSongMeta());
        document.getElementById('videoEndStill').addEventListener('blur', () => this.saveSongMeta());
        document.getElementById('lyricThemeLightBtn').addEventListener('click', () => this.setLyricTheme('light'));
        document.getElementById('lyricThemeDarkBtn').addEventListener('click', () => this.setLyricTheme('dark'));

        const lyricsDisplay = document.getElementById('lyricsDisplay');
        lyricsDisplay.addEventListener('mousedown', (e) => {
            if (this.liveMode || this.playMode || this.splitMode || this.downbeatMode || this.eraseMode || e.target.closest('.lyric-split, .lyric-downbeat')) e.preventDefault();
        });
        lyricsDisplay.addEventListener('pointerdown', (e) => this.handleSplitPointerDown(e));
        lyricsDisplay.addEventListener('click', (e) => this.handleLyricsClick(e));
        lyricsDisplay.addEventListener('scroll', () => {
            if (this.liveProgrammaticScroll || performance.now() < this.liveIgnoreScrollUntil) return;
            this.positionLyricOverlays();
        });
        lyricsDisplay.addEventListener('wheel', () => {
            if (this.liveMode && this.liveAutoScroll) this.noteLiveUserScroll();
        }, { passive: true });
        document.addEventListener('pointermove', (e) => this.handleSplitPointerMove(e));
        document.addEventListener('pointerup', (e) => this.handleSplitPointerUp(e));
        document.addEventListener('pointercancel', (e) => this.handleSplitPointerUp(e));

        document.getElementById('cancelChordBtn').addEventListener('click', () => this.closeChordModal());
        document.getElementById('saveChordBtn').addEventListener('click', () => this.saveChord());
        document.getElementById('removeChordBtn').addEventListener('click', () => this.removePendingChord());
        document.getElementById('chordInput').addEventListener('input', (e) => {
            if (this.pendingEdit) {
                this.pendingEdit.chord = e.target.value;
            }
            this.updateChordSuggestions();
            this.updateChordColorButton();
        });
        this.bindChordColorPicker();
        document.getElementById('chordInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.saveChord();
        });

        this.bindHandle('startHandle', 'start');
        this.bindHandle('endHandle', 'end');

        document.addEventListener('keydown', (e) => this.handleKeydown(e));
        window.addEventListener('scroll', () => {
            this.positionHandles();
            this.positionLyricOverlays();
        }, true);
        window.addEventListener('resize', () => {
            this.positionHandles();
            this.positionLyricOverlays();
        });
    }

    bindHandle(id, which) {
        const handle = document.getElementById(id);

        const onPointerDown = (e) => {
            if (!this.pendingEdit) return;
            e.preventDefault();
            e.stopPropagation();
            this.draggingHandle = which;
            handle.classList.add('dragging');
            document.getElementById('lyricsDisplay').classList.add('dragging');
            if (handle.setPointerCapture && e.pointerId != null) {
                handle.setPointerCapture(e.pointerId);
            }
        };

        const onPointerMove = (e) => {
            if (this.draggingHandle !== which) return;
            e.preventDefault();
            this.adjustSelectionFromPoint(e.clientX, e.clientY);
        };

        const onPointerUp = (e) => {
            if (this.draggingHandle !== which) return;
            e.preventDefault();
            this.draggingHandle = null;
            handle.classList.remove('dragging');
            document.getElementById('lyricsDisplay').classList.remove('dragging');
            this.ignoreAnnotationClick = true;
            setTimeout(() => { this.ignoreAnnotationClick = false; }, 300);
        };

        handle.addEventListener('pointerdown', onPointerDown);
        handle.addEventListener('pointermove', onPointerMove);
        handle.addEventListener('pointerup', onPointerUp);
        handle.addEventListener('pointercancel', onPointerUp);

        handle.addEventListener('touchstart', (e) => {
            if (!this.pendingEdit) return;
            e.preventDefault();
            e.stopPropagation();
            const touch = e.changedTouches[0];
            this.draggingHandle = which;
            handle.classList.add('dragging');
            document.getElementById('lyricsDisplay').classList.add('dragging');
            this._touchHandle = which;
            this._lastTouch = touch;
        }, { passive: false });

        handle.addEventListener('touchmove', (e) => {
            if (this.draggingHandle !== which) return;
            e.preventDefault();
            const touch = e.changedTouches[0];
            this.adjustSelectionFromPoint(touch.clientX, touch.clientY);
        }, { passive: false });

        handle.addEventListener('touchend', (e) => {
            if (this.draggingHandle !== which) return;
            e.preventDefault();
            this.draggingHandle = null;
            handle.classList.remove('dragging');
            document.getElementById('lyricsDisplay').classList.remove('dragging');
            this.ignoreAnnotationClick = true;
            setTimeout(() => { this.ignoreAnnotationClick = false; }, 300);
        }, { passive: false });
    }

    handleKeydown(e) {
        if (this.currentView === 'scales' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            const tag = e.target && e.target.tagName;
            if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
                e.preventDefault();
                this.stepScale(e.key === 'ArrowRight' ? 1 : -1);
                return;
            }
        }
        if (e.key === 'Escape' && this.liveScalePianoOpen) {
            e.preventDefault();
            this.closeLiveScalePiano();
            return;
        }
        if (e.key === 'Escape' && this.chordTestOpen) {
            e.preventDefault();
            this.stopChordTest();
            return;
        }
        if (e.key === 'Escape' && this.livePianoOpen) {
            e.preventDefault();
            this.closeLivePiano();
            return;
        }
        if (e.key === 'Escape' && this.liveFullscreen) {
            e.preventDefault();
            this.exitLiveFullscreen();
            return;
        }
        if (this.currentView !== 'annotation') return;
        const key = e.key.toLowerCase();
        if ((e.metaKey || e.ctrlKey) && key === 'z') {
            e.preventDefault();
            if (e.shiftKey) this.redo();
            else this.undo();
        } else if ((e.metaKey || e.ctrlKey) && key === 'y') {
            e.preventDefault();
            this.redo();
        } else if (e.key === 'Escape' && this.pendingEdit) {
            this.closeChordModal();
        }
    }

    showView(viewName) {
        if (this.liveMode && viewName !== 'live') this.exitLiveMode();
        if (viewName !== 'scales') this.disconnectScalePiano();
        if (this.currentView === 'beats' && viewName !== 'beats') this.beatMaker?.leave();
        document.querySelectorAll('.view').forEach(view => view.classList.remove('active'));

        if (viewName === 'songList') {
            this.closeChordModal();
            document.getElementById('songListView').classList.add('active');
            this.renderSongList();
        } else if (viewName === 'allChords') {
            this.closeChordModal();
            document.getElementById('allChordsView').classList.add('active');
            this.renderAllChords();
        } else if (viewName === 'scales') {
            this.closeChordModal();
            document.getElementById('scalesView').classList.add('active');
            this.renderScaleCard();
        } else if (viewName === 'beats') {
            this.closeChordModal();
            document.getElementById('beatsView').classList.add('active');
            this.currentView = 'beats';
            this.beatMaker?.enter();
            return;
        } else if (viewName === 'live') {
            this.enterLiveMode();
            return;
        } else if (viewName === 'scan') {
            this.closeChordModal();
            document.getElementById('scanView').classList.add('active');
        } else if (viewName === 'editor') {
            this.closeChordModal();
            document.getElementById('editorView').classList.add('active');
            this.applyTextAlign();
        } else if (viewName === 'annotation') {
            this.ensureLyricsDisplayIn('annotationLyricsHost');
            document.getElementById('annotationView').classList.add('active');
            this.setSplitMode(false);
            this.setDownbeatMode(false);
            this.setEraseMode(false);
            this.setPlayMode(false);
            this.ensureSplits();
            this.ensureDownbeats();
            this.initHistory();
            this.renderAnnotationView();
        }

        this.currentView = viewName;
    }

    ensureLyricsDisplayIn(hostId) {
        const display = document.getElementById('lyricsDisplay');
        const host = document.getElementById(hostId);
        if (!display || !host || display.parentElement === host) return;
        host.appendChild(display);
    }

    enterLiveMode() {
        this.liveMode = true;
        this.closeChordModal();
        this.setSplitMode(false);
        this.setDownbeatMode(false);
        this.setEraseMode(false);
        this.ensureLyricsDisplayIn('liveLyricsHost');
        document.getElementById('lyricsDisplay')?.classList.add('is-live');
        document.getElementById('liveView').classList.add('active');
        this.currentView = 'live';
        this.liveLoops?.enter();
        this.populateLiveSongSelect();
        if (this.songs.length) {
            const index = this.editingIndex >= 0 && this.editingIndex < this.songs.length
                ? this.editingIndex
                : 0;
            this.openLiveSong(index);
        } else {
            this.currentSong = null;
            this.renderLiveEmpty();
            this.syncLiveScaleField();
            this.updateLiveScaleLabel();
            this.updateLiveScrollControls();
        }
    }

    exitLiveMode() {
        this.liveLoops?.leave();
        this.closeLivePiano();
        this.closeLiveScalePiano();
        this.closeLiveScaleList();
        this.liveMode = false;
        this.sheetView = false;
        this.exitLiveFullscreen();
        this.stopLiveAutoScroll();
        this.setPlayMode(false);
        document.getElementById('lyricsDisplay')?.classList.remove('is-live', 'is-sheet');
        this.ensureLyricsDisplayIn('annotationLyricsHost');
        this.updateLiveScaleLabel();
        this.updateLiveScrollControls();
    }

    syncLiveSongsFromList() {
        this.populateLiveSongSelect();
        if (!this.songs.length) {
            this.currentSong = null;
            this.renderLiveEmpty();
            this.syncLiveScaleField();
            this.updateLiveScaleLabel();
            this.updateLiveScrollControls();
            return;
        }
        if (!this.currentSong) {
            const index = this.editingIndex >= 0 && this.editingIndex < this.songs.length
                ? this.editingIndex
                : 0;
            this.openLiveSong(index);
        }
    }

    populateLiveSongSelect() {
        const select = document.getElementById('liveSongSelect');
        if (!select) return;
        const previous = select.value;
        select.replaceChildren();
        if (!this.songs.length) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = 'No songs yet';
            select.appendChild(option);
            select.disabled = true;
            return;
        }
        select.disabled = false;
        this.songs.forEach((song, index) => {
            const option = document.createElement('option');
            option.value = String(index);
            const artist = (song.artist || '').trim();
            option.textContent = artist ? `${song.title} — ${artist}` : (song.title || 'Untitled');
            select.appendChild(option);
        });
        const preferred = this.editingIndex >= 0 ? String(this.editingIndex) : previous;
        if ([...select.options].some((option) => option.value === preferred)) {
            select.value = preferred;
        }
    }

    openLiveSong(index) {
        if (!this.songs[index]) return;
        this.editingIndex = index;
        this.currentSong = JSON.parse(JSON.stringify(this.songs[index]));
        const select = document.getElementById('liveSongSelect');
        if (select) select.value = String(index);
        this.liveTransposeOffset = 0;
        this.livePianoChordIndex = 0;
        this.syncLiveScaleField();
        if (this.currentSong.sheet && Array.isArray(this.currentSong.sheet.lines)) {
            this.renderLiveSheet();
            this.setPlayMode(true);
            this.updateLiveScaleLabel();
            this.updateLiveScrollControls();
            this.setLyricsScrollTop(0);
            return;
        }
        this.sheetView = false;
        document.getElementById('lyricsDisplay')?.classList.remove('is-sheet');
        this.ensureSplits();
        this.ensureDownbeats();
        this.renderAnnotationView();
        this.setPlayMode(true);
        this.updateLiveScaleLabel();
        this.updateLiveScrollControls();
        this.setLyricsScrollTop(0);
        requestAnimationFrame(() => this.positionLyricOverlays());
    }

    renderLiveEmpty() {
        const content = document.getElementById('lyricsContent');
        const sectionOverlay = document.getElementById('lyricSectionOverlay');
        const splitOverlay = document.getElementById('lyricSplitOverlay');
        if (content) content.textContent = '';
        if (sectionOverlay) sectionOverlay.replaceChildren();
        if (splitOverlay) splitOverlay.replaceChildren();
        const heading = document.getElementById('lyricsSongHeading');
        if (heading) heading.textContent = 'No songs yet';
    }

    updateLiveScaleLabel() {
        const label = document.getElementById('liveScaleLabel');
        const resetBtn = document.getElementById('liveResetScaleBtn');
        if (label) {
            const scale = MusicTheory.normalizePreferredScale(this.currentSong?.scale || '');
            if (scale) {
                label.textContent = scale;
            } else if (this.liveMode && this.currentSong) {
                const steps = this.liveTransposeOffset || 0;
                label.textContent = steps === 0 ? 'Original' : (steps > 0 ? `+${steps}` : `−${Math.abs(steps)}`);
            } else {
                label.textContent = '—';
            }
        }
        if (resetBtn) {
            resetBtn.disabled = !this.liveMode || !this.currentSong || this.liveTransposeOffset === 0;
        }
        const easyBtn = document.getElementById('liveEasyBtn');
        const saveEasyBtn = document.getElementById('liveSaveEasyBtn');
        const saved = this.savedEasySteps();
        const steps = this.liveTransposeOffset || 0;
        const hasSong = this.liveMode && !!this.currentSong;
        if (easyBtn) {
            const ready = hasSong && saved != null;
            easyBtn.disabled = !ready;
            easyBtn.classList.toggle('is-active', ready && saved === steps);
            const savedLabel = saved == null ? 'No saved easy transpose' : `Apply saved transpose, ${this.formatLiveSteps(saved)}`;
            easyBtn.title = savedLabel;
            easyBtn.setAttribute('aria-label', savedLabel);
        }
        if (saveEasyBtn) {
            saveEasyBtn.disabled = !hasSong || (saved != null && saved === steps);
            saveEasyBtn.title = 'Save this transpose as easy';
        }
        this.renderLiveChordList();
    }

    liveChordSequence() {
        const song = this.currentSong;
        if (!this.liveMode || !song) return [];
        const sheet = song.sheet && Array.isArray(song.sheet.lines);
        const steps = sheet ? (this.liveTransposeOffset || 0) : 0;
        const names = [];
        const add = (raw) => {
            String(raw || '').split(/\s+/).forEach((part) => {
                const original = part.trim();
                if (!original) return;
                names.push(steps ? (MusicTheory.transposeChordName(original, steps) || original) : original);
            });
        };
        if (sheet) {
            song.sheet.lines.forEach((line) => {
                if (line.kind !== 'chords') return;
                (line.placements || []).forEach((chord) => add(chord.name));
            });
        } else {
            [...(song.annotations || [])]
                .sort((a, b) => (a.start || 0) - (b.start || 0))
                .forEach((annotation) => add(annotation.chord));
        }
        return names;
    }

    liveUniqueChordNames() {
        const song = this.currentSong;
        if (!this.liveMode || !song) return [];
        const seen = new Set();
        const names = [];
        this.liveChordSequence().forEach((shown) => {
            const key = shown.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            names.push(shown);
        });
        return names;
    }

    renderLiveChordList() {
        const host = document.getElementById('liveChordList');
        const row = document.getElementById('liveChordRow');
        if (!host) return;
        const names = this.liveUniqueChordNames();
        const right = this.currentSong && (
            this.currentSong.textAlign === 'right' || this.currentSong.sheet?.align === 'right'
        );
        host.classList.toggle('is-left', !right);
        if (row) {
            row.classList.toggle('is-left', !right);
            row.hidden = !names.length;
        }
        host.replaceChildren();
        host.hidden = !names.length;
        names.forEach((name) => {
            const item = document.createElement('span');
            item.textContent = name;
            host.appendChild(item);
        });
        if (this.livePianoOpen) this.renderLivePiano();
    }

    openLivePiano() {
        const names = this.liveUniqueChordNames();
        if (!names.length) return;
        this.livePianoOpen = true;
        if (!Number.isInteger(this.livePianoChordIndex) || this.livePianoChordIndex >= names.length) {
            this.livePianoChordIndex = 0;
        }
        const popup = document.getElementById('livePianoPopup');
        if (popup) popup.hidden = false;
        this.renderLivePiano();
        document.getElementById('closeLivePianoBtn')?.focus();
    }

    closeLivePiano() {
        this.stopChordTest();
        this.livePianoOpen = false;
        const popup = document.getElementById('livePianoPopup');
        if (popup) popup.hidden = true;
        if (this.livePianoResize) {
            this.livePianoResize.disconnect();
            this.livePianoResize = null;
        }
    }

    renderLivePiano() {
        const names = this.liveUniqueChordNames();
        const chords = document.getElementById('livePianoChords');
        const board = document.getElementById('livePianoBoard');
        if (!chords || !board) return;
        if (!names.length) {
            this.closeLivePiano();
            return;
        }
        if (!Number.isInteger(this.livePianoChordIndex) || this.livePianoChordIndex >= names.length) {
            this.livePianoChordIndex = 0;
        }
        const selected = names[this.livePianoChordIndex];
        chords.replaceChildren();
        names.forEach((name, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = name;
            button.classList.toggle('is-active', index === this.livePianoChordIndex);
            button.setAttribute('aria-pressed', index === this.livePianoChordIndex ? 'true' : 'false');
            button.addEventListener('click', () => {
                this.livePianoChordIndex = index;
                this.renderLivePiano();
                this.playPianoChord(name);
            });
            chords.appendChild(button);
        });
        this.renderLivePianoKeys(board, selected);
    }

    updateChordTestSpeedLabel() {
        const label = document.getElementById('chordTestSpeedLabel');
        const slider = document.getElementById('chordTestSpeed');
        const seconds = Math.min(10, Math.max(1, this.chordTestSeconds || 3));
        this.chordTestSeconds = seconds;
        if (slider && Number(slider.value) !== seconds) slider.value = String(seconds);
        if (label) label.textContent = `${seconds} s`;
    }

    startChordTest() {
        const names = this.liveUniqueChordNames();
        if (!names.length) return;
        this.chordTestOpen = true;
        this.chordTestCurrent = '';
        this.chordTestIgnoreCloseUntil = performance.now() + 700;
        const popup = document.getElementById('chordTestPopup');
        if (popup) popup.hidden = false;
        this.updateChordTestSpeedLabel();
        this.showNextChordTest(names);
        document.getElementById('closeChordTestBtn')?.focus();
    }

    stopChordTest() {
        this.chordTestOpen = false;
        if (this.chordTestTimer) {
            clearTimeout(this.chordTestTimer);
            this.chordTestTimer = 0;
        }
        const popup = document.getElementById('chordTestPopup');
        if (popup) popup.hidden = true;
    }

    scheduleChordTest() {
        if (this.chordTestTimer) clearTimeout(this.chordTestTimer);
        if (!this.chordTestOpen) return;
        const seconds = Math.min(10, Math.max(1, this.chordTestSeconds || 3));
        this.chordTestTimer = setTimeout(() => {
            this.chordTestTimer = 0;
            if (this.chordTestOpen) this.showNextChordTest(this.liveUniqueChordNames());
        }, seconds * 1000);
    }

    showNextChordTest(names) {
        const pool = names && names.length ? names : this.liveUniqueChordNames();
        const nameEl = document.getElementById('chordTestName');
        if (!this.chordTestOpen || !nameEl) return;
        if (!pool.length) {
            this.stopChordTest();
            return;
        }
        let next = pool[Math.floor(Math.random() * pool.length)];
        if (pool.length > 1) {
            let guard = 0;
            while (next === this.chordTestCurrent && guard < 8) {
                next = pool[Math.floor(Math.random() * pool.length)];
                guard += 1;
            }
        }
        this.chordTestCurrent = next;
        nameEl.textContent = next;
        this.scheduleChordTest();
    }

    renderLivePianoKeys(board, chord) {
        const spelled = typeof MusicTheory?.chordSpelledNotes === 'function'
            ? MusicTheory.chordSpelledNotes(chord)
            : [];
        const active = new Map(spelled.map((note) => [note.midi, note.name]));
        const midis = spelled.map((note) => note.midi);
        const start = midis.length ? midis[0] - (midis[0] % 12) : 48;
        let end = start + 24;
        if (midis.length && midis[midis.length - 1] >= end) {
            const top = midis[midis.length - 1];
            end = top - (top % 12) + 12;
        }
        board.replaceChildren();
        const whites = document.createElement('div');
        whites.className = 'piano-whites';
        const whiteMidis = [];
        for (let midi = start; midi <= end; midi += 1) {
            if ([1, 3, 6, 8, 10].includes(midi % 12)) continue;
            whiteMidis.push(midi);
            whites.appendChild(this.pianoKeyButton('piano-white', midi, active.get(midi) || ''));
        }
        whites.style.setProperty('--white-count', String(whiteMidis.length));
        board.appendChild(whites);
        for (let midi = start; midi <= end; midi += 1) {
            if (![1, 3, 6, 8, 10].includes(midi % 12)) continue;
            board.appendChild(this.pianoKeyButton('piano-black', midi, active.get(midi) || ''));
        }
        if (this.livePianoResize) this.livePianoResize.disconnect();
        this.livePianoResize = new ResizeObserver(() => this.layoutLivePianoKeys());
        this.livePianoResize.observe(board);
        requestAnimationFrame(() => this.layoutLivePianoKeys());
    }

    pianoKeyButton(className, midi, label) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.dataset.midi = String(midi);
        if (label) button.classList.add('is-on');
        button.setAttribute('aria-label', label || 'Piano key');
        const text = document.createElement('span');
        text.className = 'piano-label';
        text.textContent = label;
        button.appendChild(text);
        button.addEventListener('click', () => this.playPianoMidi(midi));
        return button;
    }

    layoutPianoKeys(board) {
        const whites = board?.querySelector('.piano-whites');
        if (!board || !whites) return;
        board.querySelectorAll('.piano-black').forEach((black) => {
            const midi = Number(black.dataset.midi);
            const white = board.querySelector(`.piano-white[data-midi="${midi - 1}"]`);
            if (!white) return;
            const width = Math.max(16, Math.round(white.offsetWidth * 0.58));
            black.style.width = `${width}px`;
            black.style.left = `${white.offsetLeft + white.offsetWidth - width / 2}px`;
        });
    }

    layoutLivePianoKeys() {
        this.layoutPianoKeys(document.getElementById('livePianoBoard'));
    }

    disconnectScalePiano() {
        if (!this.scalePianoResize) return;
        this.scalePianoResize.disconnect();
        this.scalePianoResize = null;
    }

    visibleScales() {
        return MusicTheory.filterScales(this.scales || [], this.scaleFilters);
    }

    toggleScaleFilter(group, id) {
        const key = group === 'type' ? 'types' : 'accidentals';
        const list = this.scaleFilters[key];
        const index = list.indexOf(id);
        if (index >= 0) list.splice(index, 1);
        else list.push(id);
        const visible = this.visibleScales();
        const current = this.scales[this.scaleIndex];
        if (!visible.some((scale) => scale.id === current?.id)) {
            this.scaleIndex = visible.length ? this.scales.findIndex((scale) => scale.id === visible[0].id) : 0;
        }
        this.renderScaleCard();
    }

    clearScaleFilters() {
        this.scaleFilters.types = [];
        this.scaleFilters.accidentals = [];
        this.scaleIndex = 0;
        this.renderScaleCard();
    }

    renderScaleFilters() {
        const host = document.getElementById('scaleFilters');
        if (!host) return;
        if (!host.childElementCount) {
            MusicTheory.scaleFilterButtons().forEach((filter) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'scale-filter';
                button.dataset.group = filter.group;
                button.dataset.id = filter.id;
                button.textContent = filter.label;
                button.setAttribute('aria-label', filter.group === 'accidental'
                    ? `Base note with ${filter.id === 'b' ? 'a flat' : 'a sharp'}`
                    : filter.label);
                button.addEventListener('click', () => this.toggleScaleFilter(filter.group, filter.id));
                host.appendChild(button);
            });
            const clear = document.createElement('button');
            clear.type = 'button';
            clear.className = 'scale-clear';
            clear.textContent = 'Clear all';
            clear.addEventListener('click', () => this.clearScaleFilters());
            host.appendChild(clear);
        }
        const types = new Set(this.scaleFilters.types);
        const accidentals = new Set(this.scaleFilters.accidentals);
        host.querySelectorAll('.scale-filter').forEach((button) => {
            const on = button.dataset.group === 'type'
                ? types.has(button.dataset.id)
                : accidentals.has(button.dataset.id);
            button.classList.toggle('is-on', on);
            button.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        const clear = host.querySelector('.scale-clear');
        if (clear) clear.disabled = !this.scaleFilters.types.length && !this.scaleFilters.accidentals.length;
    }

    setScaleOctaves(count) {
        const next = count === 2 ? 2 : 1;
        if (this.scaleOctaves === next) return;
        this.scaleOctaves = next;
        this.renderScaleCard();
    }

    syncScaleOctaveButtons() {
        const one = document.getElementById('scaleOneOctaveBtn');
        const two = document.getElementById('scaleTwoOctaveBtn');
        const octaves = this.scaleOctaves === 2 ? 2 : 1;
        if (one) {
            one.classList.toggle('is-on', octaves === 1);
            one.setAttribute('aria-pressed', octaves === 1 ? 'true' : 'false');
        }
        if (two) {
            two.classList.toggle('is-on', octaves === 2);
            two.setAttribute('aria-pressed', octaves === 2 ? 'true' : 'false');
        }
    }

    stepScale(delta) {
        const visible = this.visibleScales();
        if (!visible.length || !delta) return;
        const current = this.scales[this.scaleIndex];
        let pos = visible.findIndex((scale) => scale.id === current?.id);
        if (pos < 0) pos = 0;
        else pos = (pos + delta + visible.length) % visible.length;
        this.scaleIndex = this.scales.findIndex((scale) => scale.id === visible[pos].id);
        this.renderScaleCard();
    }

    renderScaleCard() {
        this.renderScaleFilters();
        this.syncScaleOctaveButtons();
        const scales = this.scales || [];
        const visible = this.visibleScales();
        const title = document.getElementById('scaleTitle');
        const count = document.getElementById('scaleCount');
        const notes = document.getElementById('scaleNotes');
        const board = document.getElementById('scalePiano');
        const empty = document.getElementById('scaleEmpty');
        if (!title || !count || !notes || !board || !scales.length) return;
        if (!visible.length) {
            title.textContent = '';
            count.textContent = '0 / 0';
            notes.textContent = '';
            board.replaceChildren();
            if (empty) empty.hidden = false;
            this.disconnectScalePiano();
            return;
        }
        if (empty) empty.hidden = true;
        if (!Number.isInteger(this.scaleIndex) || this.scaleIndex < 0 || this.scaleIndex >= scales.length) {
            this.scaleIndex = 0;
        }
        let scale = scales[this.scaleIndex];
        if (!visible.some((item) => item.id === scale.id)) {
            scale = visible[0];
            this.scaleIndex = scales.findIndex((item) => item.id === scale.id);
        }
        const position = visible.findIndex((item) => item.id === scale.id);
        title.textContent = scale.title;
        count.textContent = `${position + 1} / ${visible.length}`;
        notes.textContent = scale.notes.map((note) => note.name).join('  ');
        this.paintScalePiano(board, scale, this.scaleOctaves === 2 ? 2 : 1);
        this.disconnectScalePiano();
        this.scalePianoResize = new ResizeObserver(() => this.layoutPianoKeys(board));
        this.scalePianoResize.observe(board);
        requestAnimationFrame(() => this.layoutPianoKeys(board));
    }

    paintScalePiano(board, scale, octaves) {
        if (!board || !scale) return;
        const count = octaves === 2 ? 2 : 1;
        const start = 60;
        const end = start + (count * 12);
        const spelled = MusicTheory.scaleKeyboardNotes(scale, start, end);
        const active = new Map(spelled.map((note) => [note.midi, note.name]));
        board.replaceChildren();
        const whites = document.createElement('div');
        whites.className = 'piano-whites';
        let whiteCount = 0;
        for (let midi = start; midi <= end; midi += 1) {
            if ([1, 3, 6, 8, 10].includes(midi % 12)) continue;
            whiteCount += 1;
            whites.appendChild(this.pianoKeyButton('piano-white', midi, active.get(midi) || ''));
        }
        whites.style.setProperty('--white-count', String(whiteCount));
        board.appendChild(whites);
        for (let midi = start; midi <= end; midi += 1) {
            if (![1, 3, 6, 8, 10].includes(midi % 12)) continue;
            board.appendChild(this.pianoKeyButton('piano-black', midi, active.get(midi) || ''));
        }
        board.setAttribute('aria-label', `${scale.title} on piano keys`);
    }

    storedTheoryScale() {
        const id = this.currentSong && this.currentSong.scaleId;
        if (!id) return null;
        return (this.scales || []).find((scale) => scale.id === id) || null;
    }

    songTheoryScale() {
        const scale = this.storedTheoryScale();
        if (!scale) return null;
        const steps = this.liveMode ? (this.liveTransposeOffset || 0) : 0;
        if (!steps) return scale;
        const nextId = MusicTheory.transposeScaleId(scale.id, steps);
        return (this.scales || []).find((item) => item.id === nextId) || scale;
    }

    storedScaleIdForChoice(scaleId) {
        const scale = (this.scales || []).find((item) => item.id === scaleId) || null;
        if (!scale) return '';
        const steps = this.liveMode ? (this.liveTransposeOffset || 0) : 0;
        if (!steps) return scale.id;
        const originalId = MusicTheory.transposeScaleId(scale.id, -steps);
        return (this.scales || []).some((item) => item.id === originalId) ? originalId : scale.id;
    }

    syncLiveScaleField(forceValue) {
        const input = document.getElementById('liveScaleSearch');
        const button = document.getElementById('liveScalePianoBtn');
        const findBtn = document.getElementById('liveScaleFindBtn');
        const hasSong = this.liveMode && !!this.currentSong;
        const scale = hasSong ? this.songTheoryScale() : null;
        if (input) {
            input.disabled = !hasSong;
            // A pick keeps the field focused, so the title has to be written anyway.
            // Leaving it blank lets the later blur commit wipe the scale just chosen.
            if (forceValue === true || document.activeElement !== input) {
                input.value = scale ? scale.title : '';
            }
        }
        if (button) button.disabled = !scale;
        if (findBtn) findBtn.disabled = !hasSong || !this.liveChordSequence().length;
        if (this.liveScalePianoOpen && !scale) this.closeLiveScalePiano();
        else if (this.liveScalePianoOpen) this.renderLiveScalePiano();
    }

    bindLiveScalePicker() {
        const input = document.getElementById('liveScaleSearch');
        const list = document.getElementById('liveScaleList');
        const button = document.getElementById('liveScalePianoBtn');
        const findBtn = document.getElementById('liveScaleFindBtn');
        if (!input || !list) return;
        input.addEventListener('focus', () => this.openLiveScaleList());
        input.addEventListener('input', () => {
            this.liveScaleHighlight = -1;
            this.openLiveScaleList();
        });
        input.addEventListener('keydown', (event) => this.onLiveScaleKeydown(event));
        input.addEventListener('blur', () => {
            setTimeout(() => {
                if (!list.contains(document.activeElement)) this.commitLiveScaleField();
            }, 120);
        });
        list.addEventListener('mousedown', (event) => event.preventDefault());
        button?.addEventListener('click', () => this.openLiveScalePiano());
        findBtn?.addEventListener('click', () => this.findBestLiveScale());
        document.getElementById('closeLiveScalePianoBtn')?.addEventListener('click', () => this.closeLiveScalePiano());
        document.getElementById('liveScalePianoPopup')?.addEventListener('click', (event) => {
            if (event.target.id === 'liveScalePianoPopup') this.closeLiveScalePiano();
        });
        document.getElementById('liveScaleOneOctaveBtn')?.addEventListener('click', () => this.setLiveScaleOctaves(1));
        document.getElementById('liveScaleTwoOctaveBtn')?.addEventListener('click', () => this.setLiveScaleOctaves(2));
        document.addEventListener('click', (event) => {
            if (!event.target.closest('.live-scale-combo')) this.closeLiveScaleList();
        });
    }

    liveScaleMatches() {
        const input = document.getElementById('liveScaleSearch');
        const query = (input?.value || '').trim().toLowerCase();
        const selected = this.songTheoryScale();
        const showAll = !query || (selected && query === selected.title.toLowerCase());
        return (this.scales || []).filter((scale) => showAll || scale.title.toLowerCase().includes(query));
    }

    openLiveScaleList() {
        const input = document.getElementById('liveScaleSearch');
        const list = document.getElementById('liveScaleList');
        if (!input || !list || input.disabled) return;
        const matches = this.liveScaleMatches();
        list.replaceChildren();
        if (!matches.length) {
            const empty = document.createElement('li');
            empty.className = 'live-scale-empty';
            empty.textContent = 'No matching scale';
            list.appendChild(empty);
            this.liveScaleHighlight = -1;
        } else {
            if (this.liveScaleHighlight >= matches.length) this.liveScaleHighlight = 0;
            matches.forEach((scale, index) => {
                const item = document.createElement('li');
                item.setAttribute('role', 'presentation');
                const option = document.createElement('button');
                option.type = 'button';
                option.setAttribute('role', 'option');
                option.id = `liveScaleOption${index}`;
                option.dataset.scaleId = scale.id;
                option.textContent = scale.title;
                option.classList.toggle('is-active', index === this.liveScaleHighlight);
                option.setAttribute('aria-selected', index === this.liveScaleHighlight ? 'true' : 'false');
                let picked = false;
                const choose = (event) => {
                    event.preventDefault();
                    if (picked) return;
                    picked = true;
                    this.chooseLiveScale(scale.id);
                };
                // pointerdown commits before the field can blur and clear an empty query.
                option.addEventListener('pointerdown', choose);
                option.addEventListener('click', choose);
                item.appendChild(option);
                list.appendChild(item);
            });
        }
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        const active = this.liveScaleHighlight >= 0 ? `liveScaleOption${this.liveScaleHighlight}` : '';
        if (active) input.setAttribute('aria-activedescendant', active);
        else input.removeAttribute('aria-activedescendant');
    }

    closeLiveScaleList() {
        const input = document.getElementById('liveScaleSearch');
        const list = document.getElementById('liveScaleList');
        if (list) list.hidden = true;
        if (input) {
            input.setAttribute('aria-expanded', 'false');
            input.removeAttribute('aria-activedescendant');
        }
    }

    onLiveScaleKeydown(event) {
        const input = document.getElementById('liveScaleSearch');
        if (!input || input.disabled) return;
        const matches = this.liveScaleMatches();
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!matches.length) {
                this.openLiveScaleList();
                return;
            }
            const delta = event.key === 'ArrowDown' ? 1 : -1;
            const next = this.liveScaleHighlight < 0
                ? (delta > 0 ? 0 : matches.length - 1)
                : (this.liveScaleHighlight + delta + matches.length) % matches.length;
            this.liveScaleHighlight = next;
            this.openLiveScaleList();
            document.getElementById(`liveScaleOption${next}`)?.scrollIntoView({ block: 'nearest' });
            return;
        }
        if (event.key === 'Enter') {
            event.preventDefault();
            const pick = matches[this.liveScaleHighlight] || (matches.length === 1 ? matches[0] : null);
            if (pick) this.chooseLiveScale(pick.id);
            else this.commitLiveScaleField();
            return;
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            this.liveScaleHighlight = -1;
            this.closeLiveScaleList();
            this.syncLiveScaleField();
        }
    }

    commitLiveScaleField() {
        const input = document.getElementById('liveScaleSearch');
        this.closeLiveScaleList();
        if (!input || !this.currentSong) return;
        const query = input.value.trim().toLowerCase();
        if (!query) {
            this.chooseLiveScale('');
            return;
        }
        const exact = (this.scales || []).find((scale) => scale.title.toLowerCase() === query);
        if (exact) this.chooseLiveScale(exact.id);
        else this.syncLiveScaleField();
    }

    findBestLiveScale() {
        if (!this.liveMode || !this.currentSong) return;
        const chords = this.liveChordSequence();
        const scale = MusicTheory.bestScaleForChords(chords, this.scales);
        if (!scale) return;
        this.chooseLiveScale(scale.id);
    }

    chooseLiveScale(scaleId) {
        if (!this.liveMode || this.editingIndex < 0 || !this.songs[this.editingIndex] || !this.currentSong) return;
        const scale = (this.scales || []).find((item) => item.id === scaleId) || null;
        const id = this.storedScaleIdForChoice(scale ? scale.id : '');
        const input = document.getElementById('liveScaleSearch');
        if (input) input.value = scale ? scale.title : '';
        this.currentSong.scaleId = id;
        this.songs[this.editingIndex].scaleId = id;
        this.liveScaleHighlight = -1;
        this.saveData();
        this.closeLiveScaleList();
        this.syncLiveScaleField(true);
    }

    openLiveScalePiano() {
        const scale = this.songTheoryScale();
        if (!scale) return;
        this.liveScalePianoOpen = true;
        const popup = document.getElementById('liveScalePianoPopup');
        if (popup) popup.hidden = false;
        this.renderLiveScalePiano();
        document.getElementById('closeLiveScalePianoBtn')?.focus();
    }

    closeLiveScalePiano() {
        this.liveScalePianoOpen = false;
        const popup = document.getElementById('liveScalePianoPopup');
        if (popup) popup.hidden = true;
        if (this.liveScalePianoResize) {
            this.liveScalePianoResize.disconnect();
            this.liveScalePianoResize = null;
        }
    }

    setLiveScaleOctaves(count) {
        this.liveScalePianoOctaves = count === 2 ? 2 : 1;
        this.renderLiveScalePiano();
    }

    renderLiveScalePiano() {
        const scale = this.songTheoryScale();
        const title = document.getElementById('liveScalePianoTitle');
        const notes = document.getElementById('liveScalePianoNotes');
        const board = document.getElementById('liveScalePianoBoard');
        const one = document.getElementById('liveScaleOneOctaveBtn');
        const two = document.getElementById('liveScaleTwoOctaveBtn');
        if (!scale || !title || !notes || !board) return;
        const octaves = this.liveScalePianoOctaves === 2 ? 2 : 1;
        title.textContent = scale.title;
        notes.textContent = scale.notes.map((note) => note.name).join('  ');
        if (one) {
            one.classList.toggle('is-on', octaves === 1);
            one.setAttribute('aria-pressed', octaves === 1 ? 'true' : 'false');
        }
        if (two) {
            two.classList.toggle('is-on', octaves === 2);
            two.setAttribute('aria-pressed', octaves === 2 ? 'true' : 'false');
        }
        this.paintScalePiano(board, scale, octaves);
        if (this.liveScalePianoResize) this.liveScalePianoResize.disconnect();
        this.liveScalePianoResize = new ResizeObserver(() => this.layoutPianoKeys(board));
        this.liveScalePianoResize.observe(board);
        requestAnimationFrame(() => this.layoutPianoKeys(board));
    }

    playPianoMidi(midi) {
        const ctx = this.unlockAudioContext();
        if (!ctx || !Number.isFinite(midi)) return;
        this.stopPianoChord();
        const now = ctx.currentTime;
        this.playGrandPianoNote(ctx, midi, now);
        this.ensureGrandPianoSamples(ctx, [midi]);
    }

    formatLiveSteps(steps) {
        const value = steps || 0;
        if (!value) return 'Original';
        return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
    }

    savedEasySteps() {
        if (!this.currentSong || !Object.prototype.hasOwnProperty.call(this.currentSong, 'easySemitones')) return null;
        const value = Number(this.currentSong.easySemitones);
        return Number.isFinite(value) ? value : null;
    }

    saveEasyTranspose() {
        if (!this.liveMode || this.editingIndex < 0 || !this.songs[this.editingIndex] || !this.currentSong) return;
        const steps = this.liveTransposeOffset || 0;
        this.songs[this.editingIndex].easySemitones = steps;
        this.currentSong.easySemitones = steps;
        this.saveData();
        this.updateLiveScaleLabel();
    }

    applyEasyTranspose() {
        if (!this.liveMode || !this.currentSong) return;
        const target = this.savedEasySteps();
        if (target == null) return;
        const delta = target - (this.liveTransposeOffset || 0);
        if (!delta) return;
        if (this.currentSong.sheet && Array.isArray(this.currentSong.sheet.lines)) {
            this.liveTransposeOffset = target;
            const display = document.getElementById('lyricsDisplay');
            const scrollTop = display ? display.scrollTop : 0;
            this.renderLiveSheet();
            this.setLyricsScrollTop(scrollTop);
            this.updateLiveScaleLabel();
            this.syncLiveScaleField(true);
            return;
        }
        this.liveTransposeOffset = target;
        this.transposeSong(delta);
        this.updateLiveScaleLabel();
        this.syncLiveScaleField(true);
    }

    transposeLiveSong(semitones) {
        if (!this.liveMode || !this.currentSong || !semitones) return;
        if (this.currentSong.sheet && Array.isArray(this.currentSong.sheet.lines)) {
            this.liveTransposeOffset += semitones;
            const display = document.getElementById('lyricsDisplay');
            const scrollTop = display ? display.scrollTop : 0;
            this.renderLiveSheet();
            this.setLyricsScrollTop(scrollTop);
            this.updateLiveScaleLabel();
            this.syncLiveScaleField(true);
            return;
        }
        this.transposeSong(semitones);
        this.liveTransposeOffset += semitones;
        this.updateLiveScaleLabel();
        this.syncLiveScaleField(true);
    }

    resetLiveScale() {
        if (!this.liveMode || this.editingIndex < 0 || !this.liveTransposeOffset) return;
        const display = document.getElementById('lyricsDisplay');
        const scrollTop = display ? display.scrollTop : 0;
        const keepAuto = this.liveAutoScroll;
        this.stopLiveAutoScroll();
        this.openLiveSong(this.editingIndex);
        this.setLyricsScrollTop(scrollTop);
        if (keepAuto) this.startLiveAutoScroll();
        requestAnimationFrame(() => this.positionLyricOverlays());
    }

    updateLiveScrollControls() {
        const btn = document.getElementById('liveAutoScrollBtn');
        const slider = document.getElementById('liveScrollSpeed');
        const hasSong = this.liveMode && !!this.currentSong;
        if (btn) {
            btn.disabled = !hasSong;
            btn.setAttribute('aria-pressed', this.liveAutoScroll ? 'true' : 'false');
            btn.setAttribute('aria-label', this.liveAutoScroll ? 'Pause auto-scroll' : 'Start auto-scroll');
            btn.title = this.liveAutoScroll ? 'Pause auto-scroll' : 'Auto-scroll';
        }
        if (slider) {
            slider.disabled = !hasSong;
            if (document.activeElement !== slider) slider.value = String(this.liveAutoScrollSpeed);
        }
    }

    setLyricsScrollTop(top) {
        const display = document.getElementById('lyricsDisplay');
        if (!display) return;
        const prev = this.liveProgrammaticScroll;
        this.liveProgrammaticScroll = true;
        display.scrollTop = top;
        this.liveProgrammaticScroll = prev;
    }

    toggleLiveAutoScroll() {
        if (!this.liveMode || !this.currentSong) return;
        if (this.liveAutoScroll) this.stopLiveAutoScroll();
        else this.startLiveAutoScroll();
    }

    startLiveAutoScroll() {
        if (!this.liveMode || !this.currentSong) return;
        const display = document.getElementById('lyricsDisplay');
        if (!display) return;
        const max = display.scrollHeight - display.clientHeight;
        if (max <= 1) {
            this.stopLiveAutoScroll();
            return;
        }
        if (display.scrollTop >= max - 1) this.setLyricsScrollTop(0);
        this.liveAutoScroll = true;
        this.liveAutoScrollLastTs = performance.now();
        this.liveScrollCarry = 0;
        this.updateLiveScrollControls();
        if (this.liveAutoScrollTimer) clearInterval(this.liveAutoScrollTimer);
        this.liveAutoScrollTimer = setInterval(() => this.tickLiveAutoScroll(performance.now()), 33);
    }

    stopLiveAutoScroll() {
        const wasOn = this.liveAutoScroll;
        this.liveAutoScroll = false;
        this.liveAutoScrollLastTs = 0;
        this.liveScrollCarry = 0;
        this.liveUserScrolling = false;
        if (this.liveUserScrollTimer) {
            clearTimeout(this.liveUserScrollTimer);
            this.liveUserScrollTimer = 0;
        }
        this.liveProgrammaticScroll = false;
        if (this.liveAutoScrollTimer) {
            clearInterval(this.liveAutoScrollTimer);
            this.liveAutoScrollTimer = 0;
        }
        if (wasOn) {
            this.updateLiveScrollControls();
            this.positionLyricOverlays();
        }
    }

    tickLiveAutoScroll(ts) {
        if (!this.liveMode || !this.liveAutoScroll) return;
        const display = document.getElementById('lyricsDisplay');
        if (!display) {
            this.stopLiveAutoScroll();
            return;
        }
        const dt = this.liveAutoScrollLastTs
            ? Math.min(0.08, (ts - this.liveAutoScrollLastTs) / 1000)
            : 0.033;
        this.liveAutoScrollLastTs = ts;
        const max = Math.max(0, display.scrollHeight - display.clientHeight);
        if (max <= 1 || display.scrollTop >= max - 0.5) {
            this.setLyricsScrollTop(max);
            this.stopLiveAutoScroll();
            return;
        }
        if (this.liveUserScrolling) {
            this.liveAutoScrollLastTs = ts;
            this.liveScrollCarry = 0;
            return;
        }
        this.liveScrollCarry += this.liveAutoScrollSpeed * dt;
        const step = Math.floor(this.liveScrollCarry);
        if (step < 1) return;
        this.liveScrollCarry -= step;
        this.liveIgnoreScrollUntil = performance.now() + 50;
        const prev = this.liveProgrammaticScroll;
        this.liveProgrammaticScroll = true;
        display.scrollTop += step;
        this.liveProgrammaticScroll = prev;
    }

    noteLiveUserScroll() {
        if (!this.liveMode || !this.liveAutoScroll) return;
        this.liveUserScrolling = true;
        if (this.liveUserScrollTimer) clearTimeout(this.liveUserScrollTimer);
        this.liveUserScrollTimer = setTimeout(() => {
            this.liveUserScrolling = false;
            this.liveAutoScrollLastTs = performance.now();
            this.liveUserScrollTimer = 0;
        }, 220);
    }

    beginLivePointer(e) {
        if (!this.liveMode || e.button) return;
        this.livePointer = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    }

    moveLivePointer(e) {
        if (!this.livePointer || e.pointerId !== this.livePointer.id) return;
        const dx = e.clientX - this.livePointer.x;
        const dy = e.clientY - this.livePointer.y;
        if (dx * dx + dy * dy < 36) return;
        this.livePointer.moved = true;
        this.noteLiveUserScroll();
    }

    endLivePointer(e) {
        if (!this.livePointer || (e && e.pointerId !== this.livePointer.id)) return;
        if (this.livePointer.moved) {
            this.ignoreSplitClick = true;
            setTimeout(() => { this.ignoreSplitClick = false; }, 400);
            this.noteLiveUserScroll();
        }
        this.livePointer = null;
    }

    toggleLiveFullscreen() {
        if (!this.liveMode) return;
        if (this.liveFullscreen) this.exitLiveFullscreen();
        else this.enterLiveFullscreen();
    }

    enterLiveFullscreen() {
        this.applyLiveFullscreen(true);
        const view = document.getElementById('liveView');
        const request = view?.requestFullscreen || view?.webkitRequestFullscreen;
        if (request) Promise.resolve(request.call(view)).catch(() => {});
    }

    exitLiveFullscreen() {
        this.applyLiveFullscreen(false);
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (document.fullscreenElement && exit) Promise.resolve(exit.call(document)).catch(() => {});
    }

    applyLiveFullscreen(on) {
        if (on) this.closeLivePiano();
        this.liveFullscreen = on;
        document.getElementById('liveView')?.classList.toggle('is-fullscreen', on);
        document.body.classList.toggle('live-fullscreen', on);
        this.updateLiveFullscreenButton();
        this.updateLiveHideChordsButton();
        requestAnimationFrame(() => this.positionLyricOverlays());
    }

    updateLiveHideChordsButton() {
        const btn = document.getElementById('liveHideChordsBtn');
        if (!btn) return;
        const show = this.liveMode && this.liveFullscreen;
        btn.hidden = !show;
        const chordsVisible = !this.lyricLayerHidden('chords');
        btn.setAttribute('aria-pressed', chordsVisible ? 'true' : 'false');
        btn.classList.toggle('is-off', !chordsVisible);
        btn.setAttribute('aria-label', chordsVisible ? 'Hide chords' : 'Show chords');
        btn.title = chordsVisible ? 'Hide chords' : 'Show chords';
    }

    syncLiveFullscreenFromBrowser() {
        if (!this.liveMode) return;
        const view = document.getElementById('liveView');
        const nativeOn = document.fullscreenElement === view;
        if (!nativeOn && this.liveFullscreen && document.fullscreenElement == null) {
            this.applyLiveFullscreen(false);
        }
    }

    updateLiveFullscreenButton() {
        const btn = document.getElementById('liveFullscreenBtn');
        if (!btn) return;
        btn.setAttribute('aria-pressed', this.liveFullscreen ? 'true' : 'false');
        btn.setAttribute('aria-label', this.liveFullscreen ? 'Exit full screen' : 'Full screen lyrics');
        btn.title = this.liveFullscreen ? 'Exit full screen' : 'Full screen';
    }

    createNewSong() {
        this.editingIndex = -1;
        this.currentSong = {
            title: '',
            artist: '',
            lyrics: '',
            annotations: [],
            textAlign: 'left',
            scale: '',
            timeTop: 4,
            timeBottom: 4,
            tempo: '',
            lyricTheme: 'light',
            chordsLocked: false,
            splits: [],
            downbeats: [],
            videoSeconds: 60,
            videoStillSeconds: 7,
            videoEndStillSeconds: 7,
            chordColors: {},
            createdAt: new Date().toISOString(),
            id: SongSync.createSongId()
        };

        document.getElementById('editorTitle').textContent = 'New Song';
        document.getElementById('songTitle').value = '';
        document.getElementById('songArtist').value = '';
        document.getElementById('songLyrics').value = '';
        this.applyTextAlign();

        this.showView('editor');
    }

    editSong(index) {
        this.editingIndex = index;
        this.currentSong = JSON.parse(JSON.stringify(this.songs[index]));

        document.getElementById('editorTitle').textContent = 'Edit Song';
        document.getElementById('songTitle').value = this.currentSong.title;
        document.getElementById('songArtist').value = this.currentSong.artist || '';
        document.getElementById('songLyrics').value = this.currentSong.lyrics;
        this.applyTextAlign();

        this.showView('editor');
    }

    saveSong() {
        const title = document.getElementById('songTitle').value.trim();
        const lyrics = document.getElementById('songLyrics').value.trim();

        if (!title) {
            alert('Please enter a song title');
            return;
        }

        if (!lyrics) {
            alert('Please enter song lyrics');
            return;
        }

        this.currentSong.title = title;
        this.currentSong.artist = document.getElementById('songArtist').value.trim();
        if (this.currentSong.sheet && this.currentSong.lyrics !== lyrics) delete this.currentSong.sheet;
        this.currentSong.lyrics = lyrics;
        this.currentSong.textAlign = this.getSongTextAlign(this.currentSong);

        if (this.editingIndex >= 0) {
            this.songs[this.editingIndex] = this.currentSong;
        } else {
            this.songs.push(this.currentSong);
            this.editingIndex = this.songs.length - 1;
        }

        this.saveData();
        this.showView('songList');
    }

    deleteSong(index) {
        if (confirm('Are you sure you want to delete this song?')) {
            this.songs.splice(index, 1);
            this.saveData();
            this.renderSongList();
        }
    }

    proceedToAnnotation() {
        const title = document.getElementById('songTitle').value.trim();
        const lyrics = document.getElementById('songLyrics').value.trim();

        if (!title || !lyrics) {
            alert('Please enter both title and lyrics before adding chords');
            return;
        }

        this.currentSong.title = title;
        this.currentSong.artist = document.getElementById('songArtist').value.trim();
        this.currentSong.lyrics = lyrics;
        this.currentSong.textAlign = this.getSongTextAlign(this.currentSong);

        if (!this.currentSong.annotations) {
            this.currentSong.annotations = [];
        }

        this.showView('annotation');
    }

    initHistory() {
        this.history = [this.snapshotSongState()];
        this.historyIndex = 0;
        this.updateUndoRedoButtons();
    }

    snapshotSongState() {
        return {
            annotations: JSON.parse(JSON.stringify(this.currentSong.annotations || [])),
            splits: [...this.getSplits()],
            downbeats: [...this.getDownbeats()],
            downbeatsEqualized: this.currentSong.downbeatsEqualized === true,
            scale: this.currentSong.scale || '',
            recentChords: [...(this.currentSong.recentChords || [])]
        };
    }

    historyEntry(entry) {
        if (Array.isArray(entry)) {
            return {
                annotations: entry,
                splits: this.getSplits(),
                downbeats: this.getDownbeats(),
                downbeatsEqualized: this.currentSong?.downbeatsEqualized === true,
                scale: this.currentSong?.scale || ''
            };
        }
        return entry;
    }

    applySongState(state) {
        const entry = this.historyEntry(state);
        this.currentSong.annotations = JSON.parse(JSON.stringify(entry.annotations || []));
        if (Array.isArray(entry.splits)) {
            this.currentSong.splits = [...entry.splits];
        }
        if (Array.isArray(entry.downbeats)) {
            this.currentSong.downbeats = [...entry.downbeats];
        }
        if (entry.downbeatsEqualized != null) {
            this.currentSong.downbeatsEqualized = entry.downbeatsEqualized === true;
        }
        this.currentSong.scale = entry.scale || '';
        if (Array.isArray(entry.recentChords)) {
            this.currentSong.recentChords = [...entry.recentChords];
        }
        this.normalizeSplits();
        this.normalizeDownbeats();
    }

    commitAnnotations(annotations) {
        this.commitSongState({ annotations });
    }

    commitSongState(patch = {}) {
        if (patch.annotations) this.currentSong.annotations = patch.annotations;
        if (Array.isArray(patch.splits)) this.currentSong.splits = patch.splits;
        if (Array.isArray(patch.downbeats)) this.currentSong.downbeats = patch.downbeats;
        if (patch.downbeatsEqualized != null) this.currentSong.downbeatsEqualized = patch.downbeatsEqualized === true;
        this.normalizeSplits();
        this.normalizeDownbeats();
        this.history = this.history.slice(0, this.historyIndex + 1);
        this.history.push(this.snapshotSongState());
        this.historyIndex++;
        this.updateUndoRedoButtons();
        this.persistCurrentSong();
    }

    persistCurrentSong() {
        if (this.liveMode) {
            this.updateLyricsMetaPreview();
            this.updateLiveScaleLabel();
            return;
        }
        if (this.editingIndex >= 0 && this.currentSong) {
            this.songs[this.editingIndex] = this.currentSong;
            this.saveData();
        }
        this.updateLyricsMetaPreview();
    }

    undo() {
        if (this.historyIndex <= 0) return;
        this.closeChordModal();
        this.historyIndex--;
        this.applySongState(this.history[this.historyIndex]);
        this.persistCurrentSong();
        this.renderAnnotationView();
        this.updateUndoRedoButtons();
    }

    redo() {
        if (this.historyIndex >= this.history.length - 1) return;
        this.closeChordModal();
        this.historyIndex++;
        this.applySongState(this.history[this.historyIndex]);
        this.persistCurrentSong();
        this.renderAnnotationView();
        this.updateUndoRedoButtons();
    }

    updateUndoRedoButtons() {
        document.getElementById('undoBtn').disabled = this.historyIndex <= 0;
        document.getElementById('redoBtn').disabled = this.historyIndex >= this.history.length - 1;
    }

    getSongTextAlign(song) {
        if (!song) return 'left';
        if (song.textAlign === 'right' || song.textAlign === 'left') {
            return song.textAlign;
        }
        return /[\u0600-\u06FF]/.test(song.lyrics || '') ? 'right' : 'left';
    }

    setTextAlign(align) {
        if (!this.currentSong) {
            this.currentSong = { textAlign: align, annotations: [] };
        }
        this.currentSong.textAlign = align === 'right' ? 'right' : 'left';
        this.applyTextAlign();
    }

    applyTextAlign() {
        const align = this.getSongTextAlign(this.currentSong);
        const textarea = document.getElementById('songLyrics');
        const display = document.getElementById('lyricsDisplay');
        const leftBtn = document.getElementById('alignLeftBtn');
        const rightBtn = document.getElementById('alignRightBtn');

        textarea.classList.toggle('align-left', align === 'left');
        textarea.classList.toggle('align-right', align === 'right');

        display.classList.toggle('align-left', align === 'left');
        display.classList.toggle('align-right', align === 'right');
        display.classList.toggle('rtl', align === 'right');

        leftBtn.classList.toggle('active', align === 'left');
        rightBtn.classList.toggle('active', align === 'right');
        leftBtn.setAttribute('aria-pressed', align === 'left' ? 'true' : 'false');
        rightBtn.setAttribute('aria-pressed', align === 'right' ? 'true' : 'false');
    }

    getLyricTheme() {
        return this.currentSong?.lyricTheme === 'dark' ? 'dark' : 'light';
    }

    setLyricTheme(theme) {
        if (!this.currentSong) return;
        this.currentSong.lyricTheme = theme === 'dark' ? 'dark' : 'light';
        this.applyLyricTheme();
        this.persistCurrentSong();
    }

    applyLyricTheme() {
        const theme = this.getLyricTheme();
        const display = document.getElementById('lyricsDisplay');
        const lightBtn = document.getElementById('lyricThemeLightBtn');
        const darkBtn = document.getElementById('lyricThemeDarkBtn');

        display.classList.toggle('theme-dark', theme === 'dark');
        lightBtn.classList.toggle('active', theme === 'light');
        darkBtn.classList.toggle('active', theme === 'dark');
        lightBtn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
        darkBtn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    }

    lyricLayerHidden(layer) {
        if (layer === 'chords') return this.currentSong?.hideChords === true;
        if (layer === 'splits') return this.currentSong?.hideSplits === true;
        if (layer === 'downbeats') return this.currentSong?.hideDownbeats === true;
        return false;
    }

    toggleLyricLayer(layer) {
        if (!this.currentSong) return;
        if (layer === 'chords') this.currentSong.hideChords = !this.lyricLayerHidden('chords');
        else if (layer === 'splits') this.currentSong.hideSplits = !this.lyricLayerHidden('splits');
        else if (layer === 'downbeats') this.currentSong.hideDownbeats = !this.lyricLayerHidden('downbeats');
        else return;
        this.applyLyricVisibility();
        this.persistCurrentSong();
    }

    applyLyricVisibility() {
        const display = document.getElementById('lyricsDisplay');
        if (display) {
            display.classList.toggle('hide-chords', this.lyricLayerHidden('chords'));
            display.classList.toggle('hide-splits', this.lyricLayerHidden('splits'));
            display.classList.toggle('hide-downbeats', this.lyricLayerHidden('downbeats'));
        }

        const sync = (id, visible) => {
            const btn = document.getElementById(id);
            if (!btn) return;
            btn.setAttribute('aria-pressed', visible ? 'true' : 'false');
            btn.classList.toggle('is-off', !visible);
        };
        sync('toggleChordsVisBtn', !this.lyricLayerHidden('chords'));
        sync('toggleSplitsVisBtn', !this.lyricLayerHidden('splits'));
        sync('toggleDownbeatsVisBtn', !this.lyricLayerHidden('downbeats'));
        this.updateLiveHideChordsButton();
    }

    renderAnnotationView() {
        if (!this.currentSong) return;
        this.sheetView = false;
        document.getElementById('lyricsDisplay')?.classList.remove('is-sheet');
        document.getElementById('annotationTitle').textContent = this.currentSong.title;
        this.updateLyricsHeading();
        this.updateSongMetaFields();
        this.applyTextAlign();
        this.applyLyricTheme();
        this.applyLyricVisibility();
        if (this.currentSong?.downbeatsEqualized && this.downbeatMode) {
            this.setDownbeatMode(false);
        }
        this.syncEqualizeButton();

        this.renderAnnotatedLyrics();
        this.updateChordLegend();
        this.positionHandles();
        if (this.liveMode) this.updateLiveScaleLabel();
    }

    updateLyricsHeading() {
        const heading = document.getElementById('lyricsSongHeading');
        heading.replaceChildren();

        const title = (this.currentSong.title || '').trim();
        const artist = (this.currentSong.artist || '').trim();

        const titleSpan = document.createElement('span');
        titleSpan.className = 'heading-title';
        titleSpan.textContent = title;
        heading.appendChild(titleSpan);

        if (artist) {
            const sep = document.createElement('span');
            sep.className = 'heading-sep';
            sep.textContent = ' - ';
            const artistSpan = document.createElement('span');
            artistSpan.className = 'heading-artist';
            artistSpan.textContent = artist;
            heading.appendChild(sep);
            heading.appendChild(artistSpan);
        }
    }

    updateSongMetaFields() {
        const scale = MusicTheory.normalizePreferredScale(this.currentSong.scale);
        this.currentSong.scale = scale;
        this.populateScaleSelect();
        document.getElementById('songScale').value = scale;
        document.getElementById('timeTop').value = this.currentSong.timeTop || 4;
        document.getElementById('timeBottom').value = this.currentSong.timeBottom || 4;
        document.getElementById('songTempo').value = this.currentSong.tempo || '';
        this.normalizeVideoTiming(this.currentSong);
        document.getElementById('videoLength').value = this.currentSong.videoSeconds;
        document.getElementById('videoStill').value = this.currentSong.videoStillSeconds;
        document.getElementById('videoEndStill').value = this.currentSong.videoEndStillSeconds;
        this.updateScaleModeButton();
        this.updateLockChordsButton();
        this.updateLyricsMetaPreview();
    }

    updateLyricsMetaPreview() {
        const scaleChip = document.getElementById('previewScaleChip');
        const timeChip = document.getElementById('previewTimeChip');
        const tempoChip = document.getElementById('previewTempoChip');
        const tempoValue = document.getElementById('previewTempoValue');
        if (!scaleChip || !timeChip || !tempoChip) return;

        const scale = (
            document.getElementById('songScale')?.value ||
            MusicTheory.normalizePreferredScale(this.currentSong?.scale || '') ||
            ''
        ).trim();
        if (scale && scale !== '—') {
            scaleChip.textContent = scale;
            scaleChip.hidden = false;
        } else {
            scaleChip.textContent = '';
            scaleChip.hidden = true;
        }

        const top = document.getElementById('timeTop')?.value || this.currentSong?.timeTop || '4';
        const bottom = document.getElementById('timeBottom')?.value || this.currentSong?.timeBottom || '4';
        timeChip.textContent = `${top}/${bottom}`;

        const tempo = (
            document.getElementById('songTempo')?.value ||
            this.currentSong?.tempo ||
            ''
        ).toString().trim();
        if (tempoValue) tempoValue.textContent = tempo;
        tempoChip.hidden = false;
    }

    saveSongMeta() {
        if (!this.currentSong) return;
        const top = parseInt(document.getElementById('timeTop').value, 10);
        const bottom = parseInt(document.getElementById('timeBottom').value, 10);
        this.currentSong.timeTop = Number.isFinite(top) && top > 0 ? top : 4;
        this.currentSong.timeBottom = Number.isFinite(bottom) && bottom > 0 ? bottom : 4;
        const tempo = parseInt(document.getElementById('songTempo').value, 10);
        this.currentSong.tempo = Number.isFinite(tempo) && tempo > 0 ? tempo : '';
        this.currentSong.videoSeconds = this.getVideoLengthSeconds();
        this.currentSong.videoStillSeconds = this.getVideoStillSeconds();
        this.currentSong.videoEndStillSeconds = this.getVideoEndStillSeconds();
        document.getElementById('timeTop').value = this.currentSong.timeTop;
        document.getElementById('timeBottom').value = this.currentSong.timeBottom;
        document.getElementById('songTempo').value = this.currentSong.tempo;
        document.getElementById('videoLength').value = this.currentSong.videoSeconds;
        document.getElementById('videoStill').value = this.currentSong.videoStillSeconds;
        document.getElementById('videoEndStill').value = this.currentSong.videoEndStillSeconds;
        this.updateLyricsMetaPreview();
        this.persistCurrentSong();
    }

    onScaleSelectChange() {
        if (!this.currentSong) return;
        const selected = document.getElementById('songScale').value;
        if (!selected) {
            this.currentSong.scale = '';
            this.populateScaleSelect();
            this.updateScaleModeButton();
            this.persistCurrentSong();
            return;
        }
        this.changeSongKey(selected);
    }

    populateScaleSelect() {
        const select = document.getElementById('songScale');
        if (!select) return;
        const current = MusicTheory.normalizePreferredScale(this.currentSong?.scale || '');
        const isMinor = this.getScaleMode() === 'minor';
        const options = MusicTheory.preferredOptions(isMinor);
        const previous = select.value;
        select.innerHTML = '';
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = '—';
        select.appendChild(placeholder);
        options.forEach((name) => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            select.appendChild(option);
        });
        select.value = current || previous || '';
        if (current && select.value !== current) {
            select.value = current;
        }
    }

    normalizeScale(value) {
        return MusicTheory.normalizeScale(value);
    }

    getDisplayAnnotations() {
        const result = (this.currentSong.annotations || []).map((annotation, index) => ({
            ...annotation,
            index,
            pending: false
        }));

        if (!this.pendingEdit) return result;

        if (this.pendingEdit.type === 'update' && result[this.pendingEdit.index]) {
            result[this.pendingEdit.index] = {
                ...result[this.pendingEdit.index],
                start: this.pendingEdit.start,
                end: this.pendingEdit.end,
                chord: this.pendingEdit.chord || result[this.pendingEdit.index].chord,
                pending: true
            };
        } else if (this.pendingEdit.type === 'create') {
            result.push({
                start: this.pendingEdit.start,
                end: this.pendingEdit.end,
                chord: this.pendingEdit.chord || '',
                index: -1,
                pending: true
            });
        }

        return result;
    }

    getSplits() {
        return Array.isArray(this.currentSong?.splits) ? this.currentSong.splits : [];
    }

    getDownbeats() {
        return Array.isArray(this.currentSong?.downbeats) ? this.currentSong.downbeats : [];
    }

    lyricLineAtOffset(offset) {
        const lyrics = this.currentSong?.lyrics || '';
        let index = Math.max(0, Math.min(offset, lyrics.length));
        if (lyrics[index] === '\n' && index < lyrics.length) index += 1;
        const start = lyrics.lastIndexOf('\n', index - 1) + 1;
        const end = lyrics.indexOf('\n', index);
        return lyrics.slice(start, end < 0 ? lyrics.length : end);
    }

    lineHasNoLetters(text) {
        try {
            return !/\p{L}/u.test(text || '');
        } catch {
            return !/[A-Za-z\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text || '');
        }
    }

    isDashOnlyLine(text) {
        return /^[\t ]*[-–—−](?:[\t ]*[-–—−])*[\t ]*$/.test(text || '');
    }

    lineHasParen(text) {
        return /[()（）]/.test(text || '');
    }

    isSpaceOnlyLineAt(offset) {
        return this.lineHasNoLetters(this.lyricLineAtOffset(offset));
    }

    sourceLinesInRange(start, end) {
        const lyrics = this.currentSong?.lyrics || '';
        const lines = [];
        let offset = start;
        while (offset < end && lyrics[offset] === '\n') offset += 1;
        while (offset < end) {
            const newline = lyrics.indexOf('\n', offset);
            const fullLine = this.lyricLineAtOffset(offset);
            if (!/^_+$/.test(fullLine.trim())) {
                lines.push({
                    start: offset,
                    spaceOnly: this.isSpaceOnlyLineAt(offset)
                });
            }
            if (newline < 0 || newline >= end) break;
            offset = newline + 1;
        }
        return lines;
    }

    vocalRowTopsForSection(section, lineHeight) {
        const lines = this.sourceLinesInRange(section.start, section.end);
        const hasLetter = lines.some((line) => !line.spaceOnly);
        const hasSpace = lines.some((line) => line.spaceOnly);
        if (!hasLetter) return [];
        const rects = [...section.lineRects]
            .filter((rect) => rect.width >= 8 && rect.height >= 1)
            .sort((a, b) => a.top - b.top || a.left - b.left);
        if (!rects.length) return [];
        const skipLeftover = (rect, next) => (
            Boolean(next) && next.top > rect.top + rect.height * 0.4 && rect.width < 28
        );
        if (!hasSpace) {
            return rects
                .filter((rect, index) => {
                    if (skipLeftover(rect, rects[index + 1])) return false;
                    if (index === rects.length - 1 && index > 0) {
                        const prev = rects[index - 1];
                        if (rect.top > prev.top + prev.height * 0.4) return false;
                    }
                    return true;
                })
                .map((rect) => rect.top);
        }
        const firstIsLetter = !lines[0].spaceOnly;
        const lastIsSpace = lines[lines.length - 1].spaceOnly;
        const sameRow = (top, other) => Math.abs(top - other) <= lineHeight * 0.4;
        if (firstIsLetter && lastIsSpace) {
            const lastTop = rects[rects.length - 1].top;
            return rects
                .filter((rect) => !sameRow(rect.top, lastTop))
                .map((rect) => rect.top);
        }
        const firstTop = rects[0].top;
        return rects
            .filter((rect) => !sameRow(rect.top, firstTop))
            .map((rect) => rect.top);
    }

    getSectionPoints() {
        const length = this.currentSong?.lyrics?.length || 0;
        const points = new Set([0, length]);
        this.getSplits().forEach((offset) => points.add(this.clampOffset(offset)));
        return Array.from(points).sort((a, b) => a - b);
    }

    collapseNearbyOffsets(offsets) {
        const sorted = [...new Set(offsets.map((value) => this.clampOffset(value)))].sort((a, b) => a - b);
        const collapsed = [];
        sorted.forEach((offset) => {
            if (!collapsed.length || offset - collapsed[collapsed.length - 1] > 1) {
                collapsed.push(offset);
            } else {
                collapsed[collapsed.length - 1] = offset;
            }
        });
        return collapsed;
    }

    deriveSplitsFromAnnotations() {
        const length = this.currentSong?.lyrics?.length || 0;
        const points = [];
        (this.currentSong.annotations || []).forEach((annotation) => {
            if (annotation.start > 0 && annotation.start < length) points.push(annotation.start);
            if (annotation.end > 0 && annotation.end < length) points.push(annotation.end);
        });
        return this.collapseNearbyOffsets(points).filter((offset) => offset > 0 && offset < length);
    }

    ensureSplits() {
        if (!this.currentSong) return;
        if (!Array.isArray(this.currentSong.splits)) {
            this.currentSong.splits = this.deriveSplitsFromAnnotations();
            this.currentSong.annotations = this.snapAnnotationsToSections(this.currentSong.annotations);
        }
        this.normalizeSplits();
    }

    normalizeSplits() {
        if (!this.currentSong) return;
        const length = this.currentSong.lyrics?.length || 0;
        this.currentSong.splits = this.collapseNearbyOffsets(this.getSplits())
            .filter((offset) => offset > 0 && offset < length);
    }

    ensureDownbeats() {
        if (!this.currentSong) return;
        if (!Array.isArray(this.currentSong.downbeats)) this.currentSong.downbeats = [];
        this.normalizeDownbeats();
    }

    normalizeDownbeats() {
        if (!this.currentSong) return;
        const length = this.currentSong.lyrics?.length || 0;
        this.currentSong.downbeats = this.collapseNearbyOffsets(this.getDownbeats())
            .filter((offset) => offset >= 0 && offset < length);
    }

    annotationForSection(start, end, annotations = this.getDisplayAnnotations()) {
        const covering = annotations.filter((annotation) => annotation.start <= start && annotation.end >= end);
        return covering.find((annotation) => annotation.pending) || covering[0] ||
            annotations.find((annotation) => annotation.start === start) || null;
    }

    snapAnnotationsToSections(annotations = this.currentSong.annotations || [], splits = this.getSplits()) {
        const length = this.currentSong?.lyrics?.length || 0;
        const points = [...new Set([
            0,
            ...this.collapseNearbyOffsets(splits).map((offset) => this.clampOffset(offset)),
            length
        ])].sort((a, b) => a - b);
        const next = [];
        for (let i = 0; i < points.length - 1; i += 1) {
            const start = points[i];
            const end = points[i + 1];
            if (start >= end) continue;
            const match = this.annotationForSection(start, end, annotations.map((annotation, index) => ({
                ...annotation,
                index,
                pending: false
            })));
            if (match?.chord) {
                next.push({ chord: match.chord, start, end });
            }
        }
        return next;
    }

    toggleSplitMode() {
        this.setSplitMode(!this.splitMode);
    }

    toggleDownbeatMode() {
        this.setDownbeatMode(!this.downbeatMode);
    }

    toggleEraseMode() {
        this.setEraseMode(!this.eraseMode);
    }

    togglePlayMode() {
        this.setPlayMode(!this.playMode);
    }

    setSplitMode(enabled) {
        this.splitMode = Boolean(enabled);
        if (this.splitMode) {
            this.downbeatMode = false;
            this.eraseMode = false;
            this.playMode = false;
            this.stopPianoChord();
            this.closeChordModal();
        }
        this.updateSplitToolButtons();
        window.getSelection()?.removeAllRanges();
    }

    setDownbeatMode(enabled) {
        if (enabled && this.currentSong?.downbeatsEqualized) return;
        this.downbeatMode = Boolean(enabled);
        if (this.downbeatMode) {
            this.splitMode = false;
            this.eraseMode = false;
            this.playMode = false;
            this.stopPianoChord();
            this.closeChordModal();
        }
        this.updateSplitToolButtons();
        window.getSelection()?.removeAllRanges();
    }

    setEraseMode(enabled) {
        this.eraseMode = Boolean(enabled);
        if (this.eraseMode) {
            this.splitMode = false;
            this.downbeatMode = false;
            this.playMode = false;
            this.stopPianoChord();
            this.closeChordModal();
        }
        this.updateSplitToolButtons();
        window.getSelection()?.removeAllRanges();
    }

    setPlayMode(enabled) {
        this.playMode = Boolean(enabled);
        if (this.playMode) {
            this.splitMode = false;
            this.downbeatMode = false;
            this.eraseMode = false;
            this.closeChordModal();
            this.unlockAudioContext();
            this.warmupGrandPianoSamples();
        } else {
            this.stopPianoChord();
        }
        this.updateSplitToolButtons();
        this.updateChordLegend();
        window.getSelection()?.removeAllRanges();
    }

    updateSplitToolButtons() {
        const splitBtn = document.getElementById('splitModeBtn');
        const downbeatBtn = document.getElementById('downbeatModeBtn');
        const eraseBtn = document.getElementById('eraseSplitsBtn');
        const playBtn = document.getElementById('playChordsBtn');
        const display = document.getElementById('lyricsDisplay');
        if (splitBtn) {
            splitBtn.classList.toggle('active', this.splitMode);
            splitBtn.setAttribute('aria-pressed', this.splitMode ? 'true' : 'false');
            splitBtn.textContent = this.splitMode ? 'Stop split' : 'Split';
        }
        if (downbeatBtn) {
            downbeatBtn.classList.toggle('active', this.downbeatMode);
            downbeatBtn.setAttribute('aria-pressed', this.downbeatMode ? 'true' : 'false');
            downbeatBtn.textContent = this.downbeatMode ? 'Stop downbeat' : 'Downbeat';
        }
        if (eraseBtn) {
            eraseBtn.classList.toggle('active', this.eraseMode);
            eraseBtn.setAttribute('aria-pressed', this.eraseMode ? 'true' : 'false');
            eraseBtn.textContent = this.eraseMode ? 'Stop erase' : 'Erase';
        }
        if (playBtn) {
            playBtn.classList.toggle('active', this.playMode);
            playBtn.setAttribute('aria-pressed', this.playMode ? 'true' : 'false');
            playBtn.textContent = this.playMode ? 'Stop play' : 'Chord play mode';
        }
        if (display) {
            display.classList.toggle('is-splitting', this.splitMode);
            display.classList.toggle('is-downbeating', this.downbeatMode);
            display.classList.toggle('is-erasing', this.eraseMode);
            display.classList.toggle('is-playing-chords', this.playMode);
            display.classList.toggle('is-equalized', this.currentSong?.downbeatsEqualized === true);
        }
        this.syncEqualizeButton();
    }

    handleLyricsClick(e) {
        if (this.draggingHandle || this.draggingSplit || this.draggingDownbeat || this.ignoreSplitClick) return;
        if (e.target.closest && e.target.closest('.sel-handle')) return;
        if (this.liveMode) {
            e.preventDefault();
            this.handlePlayChordClick(e);
            return;
        }
        if (this.eraseMode) {
            e.preventDefault();
            this.handleEraseClick(e);
            return;
        }
        if (this.splitMode) {
            e.preventDefault();
            this.handleSplitClick(e);
            return;
        }
        if (this.downbeatMode) {
            e.preventDefault();
            this.handleDownbeatClick(e);
            return;
        }
        if (this.playMode) {
            e.preventDefault();
            this.handlePlayChordClick(e);
            return;
        }
        if (e.target.closest('.lyric-split, .lyric-downbeat')) return;
        const label = e.target.closest('.chord-label');
        if (label?.dataset.start != null && label?.dataset.end != null) {
            e.stopPropagation();
            this.openSectionChord(Number(label.dataset.start), Number(label.dataset.end));
            return;
        }
        const fill = e.target.closest('.lyric-section-fill');
        if (fill?.dataset.start != null && fill?.dataset.end != null) {
            e.stopPropagation();
            this.openSectionChord(Number(fill.dataset.start), Number(fill.dataset.end));
        }
    }

    sectionAtOffset(offset) {
        const points = this.getSectionPoints();
        for (let i = 0; i < points.length - 1; i += 1) {
            const start = points[i];
            const end = points[i + 1];
            if (offset >= start && offset < end) return { start, end };
        }
        if (points.length >= 2 && offset === points[points.length - 1]) {
            return { start: points[points.length - 2], end: points[points.length - 1] };
        }
        return null;
    }

    handlePlayChordClick(e) {
        const sheetChord = e.target?.closest?.('.link-chord');
        if (sheetChord && this.sheetView) {
            if (e.cancelable && e.type !== 'pointerdown') e.preventDefault();
            e.stopPropagation();
            this.playSheetChord(sheetChord);
            return;
        }
        const hit = this.sectionFromPlayEvent(e);
        if (!hit) return;
        if (e.cancelable && e.type !== 'pointerdown') e.preventDefault();
        e.stopPropagation();
        this.playSectionChord(hit.start, hit.end, hit.target);
    }

    playSheetChord(target) {
        const name = String(target?.dataset?.chord || target?.textContent || '').trim();
        if (!name) return;
        this.flashSoundingTarget(target);
        this.playPianoChord(name);
    }

    sectionFromPlayEvent(e) {
        const x = e.clientX;
        const y = e.clientY;
        const stack = typeof document.elementsFromPoint === 'function'
            ? document.elementsFromPoint(x, y)
            : [e.target];
        for (const node of stack) {
            const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
            const label = el?.closest?.('.chord-label');
            const fill = el?.closest?.('.lyric-section-fill');
            const start = label?.dataset.start ?? fill?.dataset.start;
            const end = label?.dataset.end ?? fill?.dataset.end;
            if (start != null && end != null) {
                return { start: Number(start), end: Number(end), target: fill || label };
            }
        }
        const offset = this.clampOffset(this.getLyricOffsetFromPoint(x, y));
        const section = this.sectionAtOffset(offset);
        if (!section) return null;
        const target = document.querySelector(
            `.lyric-section-fill[data-start="${section.start}"][data-end="${section.end}"]`
        ) || document.querySelector(
            `.chord-label[data-start="${section.start}"][data-end="${section.end}"]`
        );
        return { ...section, target };
    }

    playSectionChord(start, end, target) {
        const sectionStart = this.clampOffset(start);
        const sectionEnd = this.clampOffset(end);
        const annotations = (this.currentSong.annotations || []).map((annotation, index) => ({
            ...annotation,
            index,
            pending: false
        }));
        const match = this.annotationForSection(sectionStart, sectionEnd, annotations);
        if (!match?.chord) return;
        this.flashSoundingTarget(target);
        this.playPianoChord(match.chord);
    }

    flashSoundingTarget(target) {
        document.querySelectorAll('.lyric-section-fill.is-sounding, .chord-label.is-sounding, .link-chord.is-sounding')
            .forEach((node) => node.classList.remove('is-sounding'));
        if (!target) return;
        target.classList.add('is-sounding');
        window.clearTimeout(this.soundingFillTimer);
        this.soundingFillTimer = window.setTimeout(() => {
            target.classList.remove('is-sounding');
        }, 500);
    }

    ensureAudioContext() {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!this.audioContext || this.audioContext.state === 'closed') {
            this.audioContext = new AudioCtx();
            this._audioUnlocked = false;
        }
        return this.audioContext;
    }

    unlockAudioContext() {
        const ctx = this.ensureAudioContext();
        if (!ctx) return null;
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
        }
        try {
            if (!this._htmlAudioUnlock) {
                this._htmlAudioUnlock = new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA');
                this._htmlAudioUnlock.setAttribute('playsinline', '');
                this._htmlAudioUnlock.setAttribute('webkit-playsinline', '');
                this._htmlAudioUnlock.volume = 0.01;
            }
            const played = this._htmlAudioUnlock.play();
            if (played) played.catch(() => {});
        } catch {
            // keep Web Audio unlock below
        }
        try {
            const buffer = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
            const source = ctx.createBufferSource();
            const gain = ctx.createGain();
            gain.gain.value = 0.0001;
            source.buffer = buffer;
            source.connect(gain);
            gain.connect(ctx.destination);
            source.start(0);
            this._audioUnlocked = true;
        } catch {
            // iOS may still unlock on resume()
        }
        return ctx;
    }

    stopPianoChord() {
        (this.pianoVoices || []).forEach((voice) => {
            try { voice.osc.stop(); } catch { /* already stopped */ }
            try { voice.gain.disconnect(); } catch { /* already disconnected */ }
        });
        this.pianoVoices = [];
    }

    getGrandPianoSampleMap() {
        if (this._grandPianoSampleMap) return this._grandPianoSampleMap;
        const names = [
            'C2', 'Ds2', 'Fs2', 'A2',
            'C3', 'Ds3', 'Fs3', 'A3',
            'C4', 'Ds4', 'Fs4', 'A4',
            'C5', 'Ds5', 'Fs5', 'A5', 'C6'
        ];
        this._grandPianoSampleMap = names.map((name, index) => ({
            midi: 36 + index * 3,
            file: `${name}.mp3`
        }));
        return this._grandPianoSampleMap;
    }

    nearestGrandPianoSample(midi) {
        const map = this.getGrandPianoSampleMap();
        let best = map[0];
        let bestDist = Math.abs(midi - best.midi);
        map.forEach((entry) => {
            const dist = Math.abs(midi - entry.midi);
            if (dist < bestDist) {
                best = entry;
                bestDist = dist;
            }
        });
        return best;
    }

    decodeAudioBuffer(ctx, arrayBuffer) {
        const data = arrayBuffer.slice(0);
        if (ctx.decodeAudioData.length === 1) {
            return ctx.decodeAudioData(data);
        }
        return new Promise((resolve, reject) => {
            ctx.decodeAudioData(data, resolve, reject);
        });
    }

    loadGrandPianoSample(ctx, sample) {
        this._grandSampleBuffers = this._grandSampleBuffers || new Map();
        this._grandSampleLoads = this._grandSampleLoads || new Map();
        if (this._grandSampleBuffers.has(sample.midi)) {
            return Promise.resolve(this._grandSampleBuffers.get(sample.midi));
        }
        if (this._grandSampleLoads.has(sample.midi)) {
            return this._grandSampleLoads.get(sample.midi);
        }
        const url = `https://tonejs.github.io/audio/salamander/${sample.file}`;
        const promise = fetch(url, { mode: 'cors' })
            .then((response) => {
                if (!response.ok) throw new Error('sample fetch failed');
                return response.arrayBuffer();
            })
            .then((data) => this.decodeAudioBuffer(ctx, data))
            .then((buffer) => {
                this._grandSampleBuffers.set(sample.midi, buffer);
                return buffer;
            })
            .catch(() => {
                this._grandSampleLoads.delete(sample.midi);
                return null;
            });
        this._grandSampleLoads.set(sample.midi, promise);
        return promise;
    }

    warmupGrandPianoSamples() {
        const ctx = this.unlockAudioContext();
        if (!ctx) return;
        const start = () => {
            this.getGrandPianoSampleMap().forEach((sample) => {
                this.loadGrandPianoSample(ctx, sample);
            });
        };
        if (ctx.state === 'suspended') {
            ctx.resume().then(start).catch(() => {});
            return;
        }
        start();
    }

    ensureGrandPianoSamples(ctx, notes) {
        return Promise.all(notes.map((midi) => {
            return this.loadGrandPianoSample(ctx, this.nearestGrandPianoSample(midi));
        }));
    }

    playSynthNote(ctx, midi, start) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440 * (2 ** ((midi - 69) / 12)), start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.2, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 1.1);
        this.addVoice([osc, gain]);
        return true;
    }

    playGrandPianoNote(ctx, midi, start) {
        const sample = this.nearestGrandPianoSample(midi);
        const buffer = this._grandSampleBuffers && this._grandSampleBuffers.get(sample.midi);
        if (!buffer) return this.playSynthNote(ctx, midi, start);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = 2 ** ((midi - sample.midi) / 12);
        const gain = ctx.createGain();
        const brightness = Math.max(0.72, 1 - (midi - 48) / 70);
        const peak = 0.18 * brightness;
        const dur = Math.min(buffer.duration / Math.max(source.playbackRate.value, 0.5), 4.2);
        const fadeAt = start + Math.max(dur - 0.85, 0.25);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.006);
        gain.gain.setValueAtTime(peak, fadeAt);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        source.connect(gain);
        gain.connect(ctx.destination);
        source.start(start);
        source.stop(start + dur + 0.05);
        this.addVoice([source, gain]);
        return true;
    }

    addVoice(nodes) {
        this.pianoVoices.push({
            osc: {
                stop() {
                    nodes.forEach((node) => {
                        try { node.stop?.(); } catch { /* already stopped */ }
                    });
                }
            },
            gain: {
                disconnect() {
                    nodes.forEach((node) => {
                        try { node.disconnect?.(); } catch { /* already disconnected */ }
                    });
                }
            }
        });
    }

    playPianoChord(chord) {
        const notes = typeof MusicTheory?.chordMidiNotes === 'function'
            ? MusicTheory.chordMidiNotes(chord)
            : [];
        if (!notes.length) return;
        const nowMs = performance.now();
        const playKey = this.displayChord(chord).toLowerCase();
        if (this._lastPlayKey === playKey && nowMs - (this._lastPlayAt || 0) < 280) return;
        this._lastPlayKey = playKey;
        this._lastPlayAt = nowMs;
        const ctx = this.unlockAudioContext();
        if (!ctx) return;
        this.stopPianoChord();
        const now = ctx.currentTime;
        notes.forEach((midi, index) => {
            this.playGrandPianoNote(ctx, midi, now + index * 0.012);
        });
        this.ensureGrandPianoSamples(ctx, notes);
    }

    handleSplitClick(e) {
        if (e.target.closest('.lyric-split, .lyric-downbeat')) return;
        const nearby = this.nearestSplitOffsetFromPoint(e.clientX, e.clientY);
        if (nearby != null) return;
        this.addSplitAt(this.clampOffset(this.getLyricOffsetFromPoint(e.clientX, e.clientY)));
    }

    handleDownbeatClick(e) {
        if (this.currentSong?.downbeatsEqualized) return;
        if (e.target.closest('.lyric-downbeat')) return;
        const nearby = this.nearestDownbeatOffsetFromPoint(e.clientX, e.clientY);
        if (nearby != null) return;
        this.addDownbeatAt(this.clampOffset(this.getLyricOffsetFromPoint(e.clientX, e.clientY)));
    }

    handleEraseClick(e) {
        if (this.currentSong?.downbeatsEqualized && e.target.closest('.lyric-downbeat')) return;
        const downbeatEl = this.currentSong?.downbeatsEqualized
            ? null
            : e.target.closest('.lyric-downbeat:not(.lyric-downbeat-grid)');
        if (downbeatEl) {
            this.removeDownbeatAt(Number(downbeatEl.dataset.offset));
            return;
        }
        const splitEl = e.target.closest('.lyric-split');
        if (splitEl) {
            this.removeSplitAt(Number(splitEl.dataset.offset));
            return;
        }
        const nearbyDownbeat = this.currentSong?.downbeatsEqualized
            ? null
            : this.nearestMarkFromPoint(e.clientX, e.clientY, '#lyricSplitOverlay .lyric-downbeat:not(.lyric-downbeat-grid)');
        const nearbySplit = this.nearestMarkFromPoint(e.clientX, e.clientY, '#lyricSplitOverlay .lyric-split');
        if (nearbyDownbeat && nearbySplit) {
            if (nearbyDownbeat.distance <= nearbySplit.distance) this.removeDownbeatAt(nearbyDownbeat.offset);
            else this.removeSplitAt(nearbySplit.offset);
            return;
        }
        if (nearbyDownbeat) this.removeDownbeatAt(nearbyDownbeat.offset);
        else if (nearbySplit) this.removeSplitAt(nearbySplit.offset);
    }

    handleSplitPointerDown(e) {
        if (this.liveMode) {
            this.beginLivePointer(e);
            return;
        }
        if (this.playMode) {
            if (e.button) return;
            if (e.pointerType === 'mouse') return;
            this.handlePlayChordClick(e);
            this.ignoreSplitClick = true;
            setTimeout(() => { this.ignoreSplitClick = false; }, 500);
            return;
        }
        if (this.eraseMode || e.button) return;
        if (this.currentSong?.downbeatsEqualized) {
            const downbeatEl = e.target.closest('.lyric-downbeat');
            if (downbeatEl) return;
        }
        const downbeatEl = e.target.closest('.lyric-downbeat:not(.lyric-downbeat-grid)');
        if (downbeatEl) {
            e.preventDefault();
            e.stopPropagation();
            const from = Number(downbeatEl.dataset.offset);
            this.draggingDownbeat = {
                from,
                to: from,
                moved: false,
                startX: e.clientX,
                startY: e.clientY,
                originalDownbeats: [...this.getDownbeats()]
            };
            downbeatEl.classList.add('dragging');
            document.getElementById('lyricsDisplay')?.classList.add('dragging');
            if (downbeatEl.setPointerCapture && e.pointerId != null) {
                downbeatEl.setPointerCapture(e.pointerId);
            }
            return;
        }
        const splitEl = e.target.closest('.lyric-split');
        if (!splitEl) return;
        e.preventDefault();
        e.stopPropagation();
        const from = Number(splitEl.dataset.offset);
        this.draggingSplit = {
            from,
            to: from,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            originalSplits: [...this.getSplits()],
            originalAnnotations: JSON.parse(JSON.stringify(this.currentSong.annotations || []))
        };
        splitEl.classList.add('dragging');
        document.getElementById('lyricsDisplay')?.classList.add('dragging');
        if (splitEl.setPointerCapture && e.pointerId != null) {
            splitEl.setPointerCapture(e.pointerId);
        }
    }

    handleSplitPointerMove(e) {
        if (this.liveMode) this.moveLivePointer(e);
        if (this.draggingDownbeat) {
            e.preventDefault();
            const dx = e.clientX - this.draggingDownbeat.startX;
            const dy = e.clientY - this.draggingDownbeat.startY;
            if (!this.draggingDownbeat.moved && (dx * dx + dy * dy) < 16) return;
            this.draggingDownbeat.moved = true;
            const next = this.constrainDownbeatMove(
                this.draggingDownbeat.from,
                this.clampOffset(this.getLyricOffsetFromPoint(e.clientX, e.clientY)),
                this.draggingDownbeat.originalDownbeats
            );
            if (next === this.draggingDownbeat.to) return;
            this.draggingDownbeat.to = next;
            this.applyDownbeatMove(this.draggingDownbeat.from, next, this.draggingDownbeat.originalDownbeats, false);
            return;
        }
        if (!this.draggingSplit) return;
        e.preventDefault();
        const dx = e.clientX - this.draggingSplit.startX;
        const dy = e.clientY - this.draggingSplit.startY;
        if (!this.draggingSplit.moved && (dx * dx + dy * dy) < 16) return;
        this.draggingSplit.moved = true;
        const next = this.constrainSplitMove(
            this.draggingSplit.from,
            this.clampOffset(this.getLyricOffsetFromPoint(e.clientX, e.clientY)),
            this.draggingSplit.originalSplits
        );
        if (next === this.draggingSplit.to) return;
        this.draggingSplit.to = next;
        this.applySplitMove(this.draggingSplit.from, next, this.draggingSplit.originalSplits, this.draggingSplit.originalAnnotations, false);
    }

    handleSplitPointerUp(e) {
        if (this.liveMode) this.endLivePointer(e);
        if (this.draggingDownbeat) {
            const drag = this.draggingDownbeat;
            this.draggingDownbeat = null;
            document.getElementById('lyricsDisplay')?.classList.remove('dragging');
            document.querySelectorAll('.lyric-downbeat.dragging').forEach((el) => el.classList.remove('dragging'));
            this.currentSong.downbeats = [...drag.originalDownbeats];
            if (drag.moved && drag.to != null && drag.to !== drag.from) {
                this.ignoreSplitClick = true;
                setTimeout(() => { this.ignoreSplitClick = false; }, 300);
                this.applyDownbeatMove(drag.from, drag.to, drag.originalDownbeats, true);
                return;
            }
            this.normalizeDownbeats();
            this.renderAnnotatedLyrics();
            return;
        }
        if (!this.draggingSplit) return;
        const drag = this.draggingSplit;
        this.draggingSplit = null;
        document.getElementById('lyricsDisplay')?.classList.remove('dragging');
        document.querySelectorAll('.lyric-split.dragging').forEach((el) => el.classList.remove('dragging'));

        this.currentSong.splits = [...drag.originalSplits];
        this.currentSong.annotations = JSON.parse(JSON.stringify(drag.originalAnnotations));

        if (drag.moved && drag.to != null && drag.to !== drag.from) {
            this.ignoreSplitClick = true;
            setTimeout(() => { this.ignoreSplitClick = false; }, 300);
            this.applySplitMove(drag.from, drag.to, drag.originalSplits, drag.originalAnnotations, true);
            return;
        }

        this.normalizeSplits();
        this.renderAnnotatedLyrics();
    }

    constrainSplitMove(from, offset, splits = this.getSplits()) {
        const length = this.currentSong?.lyrics?.length || 0;
        const points = [0, ...this.collapseNearbyOffsets(splits), length];
        const index = points.indexOf(from);
        if (index <= 0 || index >= points.length - 1) return from;
        const prev = points[index - 1];
        const next = points[index + 1];
        return Math.max(prev + 1, Math.min(next - 1, this.clampOffset(offset)));
    }

    applySplitMove(from, to, originalSplits, originalAnnotations, commit) {
        const point = this.constrainSplitMove(from, to, originalSplits);
        const length = this.currentSong.lyrics.length;
        const points = [0, ...this.collapseNearbyOffsets(originalSplits), length];
        const index = points.indexOf(from);
        if (index <= 0 || index >= points.length - 1) return;

        const start = points[index - 1];
        const end = points[index + 1];
        const indexed = originalAnnotations.map((annotation, i) => ({
            ...annotation,
            index: i,
            pending: false
        }));
        const left = this.annotationForSection(start, from, indexed);
        const right = this.annotationForSection(from, end, indexed);
        const skip = new Set([left?.index, right?.index].filter((value) => Number.isInteger(value) && value >= 0));
        const kept = originalAnnotations.filter((_, i) => !skip.has(i));
        if (left?.chord) kept.push({ chord: left.chord, start, end: point });
        if (right?.chord) kept.push({ chord: right.chord, start: point, end });

        const splits = this.collapseNearbyOffsets([
            ...originalSplits.filter((split) => split !== from),
            point
        ]).filter((offset) => offset > 0 && offset < length);

        if (commit) {
            this.commitSongState({ annotations: this.snapAnnotationsToSections(kept, splits), splits });
            this.renderAnnotationView();
            return;
        }

        this.currentSong.splits = splits;
        this.currentSong.annotations = this.snapAnnotationsToSections(kept, splits);
        this.renderAnnotatedLyrics();
    }

    nearestMarkFromPoint(x, y, selector, maxDistance = 12) {
        const hits = [...document.querySelectorAll(selector)];
        let best = null;
        hits.forEach((el) => {
            const rect = el.getBoundingClientRect();
            const dx = x - (rect.left + rect.width / 2);
            const dy = y - (rect.top + rect.height / 2);
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < maxDistance && (!best || distance < best.distance)) {
                best = { offset: Number(el.dataset.offset), distance };
            }
        });
        return best && Number.isFinite(best.offset) ? best : null;
    }

    nearestSplitOffsetFromPoint(x, y) {
        return this.nearestMarkFromPoint(x, y, '#lyricSplitOverlay .lyric-split')?.offset ?? null;
    }

    nearestDownbeatOffsetFromPoint(x, y) {
        return this.nearestMarkFromPoint(x, y, '#lyricSplitOverlay .lyric-downbeat:not(.lyric-downbeat-grid)')?.offset ?? null;
    }

    addSplitAt(offset) {
        this.ensureSplits();
        const length = this.currentSong.lyrics.length;
        const point = this.clampOffset(offset);
        if (point <= 0 || point >= length) return;
        if (this.getSplits().some((split) => Math.abs(split - point) <= 1)) return;

        const splits = this.collapseNearbyOffsets([...this.getSplits(), point]);
        const annotations = this.snapAnnotationsToSections(
            (this.currentSong.annotations || []).map((annotation) => {
                if (annotation.start < point && point < annotation.end) {
                    return { ...annotation, end: point };
                }
                return { ...annotation };
            }),
            splits
        );
        this.currentSong.splits = splits;
        this.commitSongState({ annotations, splits });
        this.renderAnnotationView();
    }

    removeSplitAt(offset) {
        this.ensureSplits();
        const point = this.clampOffset(offset);
        const points = this.getSectionPoints();
        const index = points.indexOf(point);
        if (index <= 0 || index >= points.length - 1) return;

        const start = points[index - 1];
        const end = points[index + 1];
        const indexed = (this.currentSong.annotations || []).map((annotation, i) => ({
            ...annotation,
            index: i,
            pending: false
        }));
        const left = this.annotationForSection(start, point, indexed);
        const right = this.annotationForSection(point, end, indexed);
        const skip = new Set([left?.index, right?.index].filter((value) => Number.isInteger(value) && value >= 0));
        const kept = (this.currentSong.annotations || []).filter((_, i) => !skip.has(i));
        if (left?.chord || right?.chord) {
            kept.push({ chord: left?.chord || right.chord, start, end });
        }

        const splits = this.getSplits().filter((split) => split !== point);
        this.commitSongState({ annotations: this.snapAnnotationsToSections(kept, splits), splits });
        this.renderAnnotationView();
    }

    constrainDownbeatMove(from, offset, downbeats = this.getDownbeats()) {
        const length = this.currentSong?.lyrics?.length || 0;
        if (length <= 0) return from;
        const points = this.collapseNearbyOffsets(downbeats)
            .filter((value) => value >= 0 && value < length);
        const index = points.indexOf(from);
        let min = 0;
        let max = length - 1;
        if (index > 0) min = points[index - 1] + 1;
        if (index >= 0 && index < points.length - 1) max = points[index + 1] - 1;
        return Math.max(min, Math.min(max, this.clampOffset(offset)));
    }

    applyDownbeatMove(from, to, originalDownbeats, commit) {
        const length = this.currentSong.lyrics.length;
        const point = this.constrainDownbeatMove(from, to, originalDownbeats);
        const downbeats = this.collapseNearbyOffsets([
            ...originalDownbeats.filter((offset) => offset !== from),
            point
        ]).filter((offset) => offset >= 0 && offset < length);

        if (commit) {
            this.commitSongState({ downbeats });
            this.renderAnnotationView();
            return;
        }

        this.currentSong.downbeats = downbeats;
        this.renderAnnotatedLyrics();
    }

    addDownbeatAt(offset) {
        this.ensureDownbeats();
        const length = this.currentSong.lyrics.length;
        const point = this.clampOffset(offset);
        if (point < 0 || point >= length) return;
        if (this.getDownbeats().some((mark) => Math.abs(mark - point) <= 1)) return;
        const downbeats = this.collapseNearbyOffsets([...this.getDownbeats(), point])
            .filter((value) => value >= 0 && value < length);
        this.commitSongState({ downbeats });
        this.renderAnnotationView();
    }

    removeDownbeatAt(offset) {
        this.ensureDownbeats();
        const point = this.clampOffset(offset);
        const downbeats = this.getDownbeats().filter((mark) => mark !== point);
        if (downbeats.length === this.getDownbeats().length) return;
        this.commitSongState({ downbeats });
        this.renderAnnotationView();
    }

    syncEqualizeButton() {
        const btn = document.getElementById('equalizeDownbeatsBtn');
        if (!btn) return;
        const on = this.currentSong?.downbeatsEqualized === true;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.textContent = on ? 'Exit beat mode' : 'Beat mode';
    }

    equalizeDownbeats() {
        if (!this.currentSong?.lyrics) return;
        this.ensureDownbeats();
        const turningOn = this.currentSong.downbeatsEqualized !== true;
        if (turningOn) {
            if (this.getDownbeats().length < 4) {
                alert('Add 4 downbeats, then tap Beat mode.');
                return;
            }
            this.currentSong.hideDownbeats = false;
            this.setDownbeatMode(false);
        }
        this.commitSongState({ downbeatsEqualized: turningOn });
        this.renderAnnotationView();
    }

    getDownbeatBars() {
        const marks = [...this.getDownbeats()].sort((a, b) => a - b);
        const bars = [];
        for (let i = 0; i < marks.length; i += 4) {
            bars.push(marks.slice(i, i + 4));
        }
        return bars;
    }

    isBeatModeFillerRange(start, end) {
        return /^[\s_]*$/.test((this.currentSong?.lyrics || '').slice(start, end));
    }

    getEqualizeBarRanges() {
        const lyrics = this.currentSong.lyrics || '';
        const marks = [...this.getDownbeats()].sort((a, b) => a - b);
        if (!marks.length) return [];
        const ranges = [];
        for (let i = 0; i < marks.length; i += 4) {
            const beats = marks.slice(i, i + 4);
            let start = i === 0 ? 0 : beats[0];
            if (i === 0) {
                while (start < beats[0] && lyrics[start] === '\n') start += 1;
            }
            const next = marks[i + 4];
            const end = next != null ? next : lyrics.length;
            ranges.push({
                beats,
                start,
                end,
                complete: beats.length === 4
            });
        }
        return ranges;
    }

    groupDownbeatsByLine(content) {
        const lineTol = 8;
        const groups = [];
        this.getDownbeats().forEach((offset) => {
            const caret = this.getCaretRectForOffset(content, offset);
            if (!caret) return;
            const mark = { offset, x: caret.left, top: caret.top };
            const line = groups.find((group) => Math.abs(group.top - mark.top) <= lineTol);
            if (line) line.marks.push(mark);
            else groups.push({ top: mark.top, marks: [mark] });
        });
        groups.forEach((group) => group.marks.sort((a, b) => a.offset - b.offset));
        return groups;
    }

    getVisualLineStart(content, lineTop, beforeOffset) {
        const lyrics = this.currentSong.lyrics || '';
        let start = 0;
        for (let i = 0; i < beforeOffset; i += 1) {
            if (lyrics[i] === '\n') start = i + 1;
        }
        for (let i = beforeOffset - 1; i >= start; i -= 1) {
            if (lyrics[i] === '\n') return i + 1;
            const caret = this.getCaretRectForOffset(content, i);
            if (caret && Math.abs(caret.top - lineTop) > 8) return i + 1;
        }
        return start;
    }

    getVisualLineEnd(content, fromOffset, lineTop) {
        const lyrics = this.currentSong.lyrics || '';
        for (let i = fromOffset; i < lyrics.length; i += 1) {
            if (lyrics[i] === '\n') return i;
            const caret = this.getCaretRectForOffset(content, i);
            if (caret && Math.abs(caret.top - lineTop) > 8) return i;
        }
        return lyrics.length;
    }

    getCharInlineEndX(content, offset, rtl) {
        const lyrics = this.currentSong.lyrics || '';
        if (!lyrics.length) return null;
        let charOffset = offset;
        if (charOffset >= lyrics.length) charOffset = lyrics.length;
        if (charOffset <= 0) {
            const caret = this.getCaretRectForOffset(content, 0);
            return caret ? caret.left : null;
        }
        const prev = charOffset - 1;
        const pos = this.getDomPositionForOffset(content, prev);
        if (!pos) {
            const caret = this.getCaretRectForOffset(content, Math.min(charOffset, lyrics.length));
            return caret ? caret.left : null;
        }
        if (pos.offset >= pos.node.textContent.length) {
            const caret = this.getCaretRectForOffset(content, Math.min(charOffset, lyrics.length));
            return caret ? caret.left : null;
        }
        const range = document.createRange();
        range.setStart(pos.node, pos.offset);
        range.setEnd(pos.node, pos.offset + 1);
        const rect = range.getBoundingClientRect();
        if (rect.width < 0.5 && rect.height < 0.5) {
            const caret = this.getCaretRectForOffset(content, Math.min(charOffset, lyrics.length));
            return caret ? caret.left : null;
        }
        return rtl ? rect.left : rect.right;
    }

    findLastWordBreak(from, to) {
        const lyrics = this.currentSong.lyrics || '';
        for (let i = to - 1; i >= from; i -= 1) {
            if (lyrics[i] === ' ' || lyrics[i] === '\t' || lyrics[i] === '\n') return i + 1;
        }
        return -1;
    }

    wouldSplitJoin(offset) {
        const lyrics = this.currentSong.lyrics || '';
        const prev = this.adjacentJoiningChar(lyrics, offset, -1);
        const next = this.adjacentJoiningChar(lyrics, offset - 1, 1);
        return this.shouldJoinArabic(prev, next);
    }

    clearDownbeatSpacing(content) {
        this.beatModeGrid = null;
        content.style.paddingInlineStart = '';
        content.querySelectorAll('.downbeat-spacer').forEach((el) => el.remove());
        content.querySelectorAll('.downbeat-stretch, .downbeat-line').forEach((el) => {
            const parent = el.parentNode;
            if (!parent) return;
            while (el.firstChild) parent.insertBefore(el.firstChild, el);
            parent.removeChild(el);
        });
    }

    insertLyricWidget(content, offset, element) {
        const pos = this.getDomPositionForOffset(content, offset);
        if (!pos) return;
        const source = pos.node.parentElement?.closest('.melody-break-source');
        if (source) {
            const brk = source.closest('.melody-break');
            if (brk?.parentNode) {
                brk.parentNode.insertBefore(element, brk.nextSibling);
                return;
            }
        }
        if (pos.offset <= 0) {
            pos.node.parentNode?.insertBefore(element, pos.node);
            return;
        }
        if (pos.offset >= pos.node.textContent.length) {
            pos.node.parentNode?.insertBefore(element, pos.node.nextSibling);
            return;
        }
        const rest = pos.node.splitText(pos.offset);
        rest.parentNode.insertBefore(element, rest);
    }

    wrapLyricStretch(content, start, end, extraPx) {
        const lyrics = this.currentSong.lyrics || '';
        if (end <= start || extraPx === 0) return;
        const startPos = this.getDomPositionForOffset(content, start);
        const endPos = this.getDomPositionForOffset(content, end);
        if (!startPos || !endPos) return;

        const range = document.createRange();
        range.setStart(startPos.node, startPos.offset);
        range.setEnd(endPos.node, endPos.offset);
        const span = document.createElement('span');
        span.className = 'downbeat-stretch';
        const join = this.joinClasses(lyrics, start, end, lyrics.slice(start, end));
        if (join) span.className += join;
        const letters = Math.max(1, end - start);
        const fontSize = parseFloat(getComputedStyle(content).fontSize) || 16;
        const spacing = Math.max(-0.35 * fontSize, extraPx / letters);
        span.style.letterSpacing = `${spacing}px`;
        try {
            span.appendChild(range.extractContents());
            range.insertNode(span);
        } catch {
            this.insertLyricWidget(content, end, this.createDownbeatSpacer(Math.max(0, extraPx), end));
        }
    }

    wrapLyricNowrap(content, start, end) {
        if (end <= start) return;
        const startPos = this.getDomPositionForOffset(content, start);
        const endPos = this.getDomPositionForOffset(content, end);
        if (!startPos || !endPos) return;
        const range = document.createRange();
        range.setStart(startPos.node, startPos.offset);
        const endLine = endPos.node.parentElement?.closest('.downbeat-line');
        const startLine = startPos.node.parentElement?.closest('.downbeat-line');
        if (endLine && endLine !== startLine) {
            range.setEndBefore(endLine);
        } else {
            range.setEnd(endPos.node, endPos.offset);
        }
        if (range.collapsed) return;
        const span = document.createElement('span');
        span.className = 'downbeat-line';
        let contents;
        try {
            contents = range.extractContents();
        } catch {
            return;
        }
        span.appendChild(contents);
        try {
            range.insertNode(span);
        } catch {
            startPos.node.parentNode?.insertBefore(span, startPos.node);
        }
    }

    createDownbeatSpacer(width, offset) {
        const spacer = document.createElement('span');
        spacer.className = 'downbeat-spacer';
        spacer.setAttribute('aria-hidden', 'true');
        spacer.style.width = `${Math.max(0, width)}px`;
        const lyrics = this.currentSong.lyrics || '';
        const prev = this.adjacentJoiningChar(lyrics, offset, -1);
        const next = this.adjacentJoiningChar(lyrics, offset - 1, 1);
        if (this.shouldJoinArabic(prev, next)) {
            spacer.classList.add('joins-prev', 'joins-next');
        }
        return spacer;
    }

    lyricInlineMetrics(content) {
        const style = getComputedStyle(content);
        const rtl = style.direction === 'rtl';
        const padLeft = parseFloat(style.paddingLeft) || 0;
        const padRight = parseFloat(style.paddingRight) || 0;
        const box = content.getBoundingClientRect();
        const innerLeft = box.left + padLeft;
        const innerRight = box.right - padRight;
        const inlineStart = rtl ? innerRight : innerLeft;
        return {
            rtl,
            padLeft,
            padRight,
            innerLeft,
            innerRight,
            innerWidth: innerRight - innerLeft,
            along: (x) => (rtl ? inlineStart - x : x - inlineStart)
        };
    }

    measureNaturalBeatWidth(content) {
        const lyrics = this.currentSong.lyrics || '';
        const { innerWidth, along } = this.lyricInlineMetrics(content);
        if (innerWidth < 8) return 4;
        const marks = [...this.getDownbeats()].sort((a, b) => a - b);
        const gaps = [];
        for (let i = 0; i < marks.length - 1; i += 1) {
            const from = marks[i];
            const to = marks[i + 1];
            const slice = lyrics.slice(from, to);
            if (slice.includes('\n')) continue;
            if (!/[^\s_]/.test(slice)) continue;
            const start = this.getCaretRectForOffset(content, from);
            const end = this.getCaretRectForOffset(content, to);
            if (!start || !end) continue;
            if (Math.abs(start.top - end.top) > 8) continue;
            const gap = along(end.left) - along(start.left);
            if (gap > 0.5) gaps.push(gap);
        }
        return Math.max(4, ...(gaps.length ? gaps : [4]));
    }

    applyDownbeatEqualSpacing(content, beatBase) {
        this.clearDownbeatSpacing(content);
        if (!this.currentSong?.downbeatsEqualized || this.draggingDownbeat) return;

        void content.offsetWidth;
        const { rtl, padLeft, padRight, innerWidth, along } = this.lyricInlineMetrics(content);
        if (innerWidth < 8) return;

        const ranges = this.getEqualizeBarRanges();
        if (!ranges.length) return;

        const wraps = ranges
            .map((range) => ({ start: range.start, end: range.end }))
            .sort((a, b) => b.start - a.start);
        wraps.forEach((wrap) => this.wrapLyricNowrap(content, wrap.start, wrap.end));
        void content.offsetWidth;

        ranges.forEach((range) => {
            const pos = this.getDomPositionForOffset(content, range.start);
            const wrap = pos?.node?.parentElement?.closest('.downbeat-line');
            if (!wrap) return;
            wrap.dataset.beatFirst = String(range.beats[0]);
            wrap.dataset.beatCount = String(range.beats.length);
            if (this.isBeatModeFillerRange(range.start, range.end)) {
                wrap.classList.add('is-beat-filler');
            }
        });

        const lines = ranges.map((range) => {
            const carets = range.beats.map((offset) => this.getCaretRectForOffset(content, offset));
            if (carets.some((caret) => !caret)) return null;
            const top = carets[0].top;
            if (carets.some((caret) => Math.abs(caret.top - top) > 8)) return null;
            const alongs = carets.map((caret) => along(caret.left));
            const startCaret = this.getCaretRectForOffset(content, range.start);
            const startAlong = startCaret ? along(startCaret.left) : alongs[0];
            const last = range.beats[range.beats.length - 1];
            const textEndX = this.getCharInlineEndX(content, range.end, rtl);
            const textEndAlong = textEndX == null ? alongs[alongs.length - 1] : along(textEndX);
            const gaps = [];
            for (let i = 0; i < alongs.length - 1; i += 1) gaps.push(alongs[i + 1] - alongs[i]);
            return {
                beats: range.beats,
                start: range.start,
                end: range.end,
                complete: range.complete,
                prefix: Math.max(0, alongs[0] - startAlong),
                alongs,
                gaps,
                afterLast: Math.max(0, textEndAlong - alongs[alongs.length - 1]),
                last
            };
        }).filter(Boolean);
        if (!lines.length) return;

        const base = beatBase > 4 ? beatBase : Math.max(4, ...(lines.flatMap((line) => line.gaps).filter((gap) => gap > 0).concat(4)));
        const maxPrefix = Math.max(0, ...lines.map((line) => line.prefix));
        const padStart = rtl ? padRight : padLeft;
        if (maxPrefix >= 0.5) {
            content.style.paddingInlineStart = `${padStart + maxPrefix}px`;
        }

        const ops = [];
        lines.forEach((line) => {
            const pos = this.getDomPositionForOffset(content, line.start);
            const wrap = pos?.node?.parentElement?.closest('.downbeat-line');
            if (line.prefix >= 0.5 && wrap) {
                wrap.style.marginInlineStart = `-${line.prefix}px`;
            }
            for (let i = 0; i < line.beats.length; i += 1) {
                const last = i === line.beats.length - 1;
                const from = line.beats[i];
                const to = last ? line.end : line.beats[i + 1];
                const current = last ? line.afterLast : line.gaps[i];
                const extra = base - current;
                if (extra < 0.5) continue;
                ops.push({
                    from,
                    to,
                    extra,
                    trailing: last
                });
            }
        });

        ops.sort((a, b) => b.from - a.from || b.to - a.to);
        ops.forEach((op) => {
            if (op.extra < 0.5) return;
            if (op.trailing) {
                const pos = this.getDomPositionForOffset(content, op.from);
                const line = pos?.node?.parentElement?.closest('.downbeat-line');
                if (line) {
                    line.appendChild(this.createDownbeatSpacer(op.extra, op.to));
                    return;
                }
            }
            if (this.findLastWordBreak(op.from, op.to) >= 0 || !this.wouldSplitJoin(op.to)) {
                let insertAt = this.findLastWordBreak(op.from, op.to);
                if (insertAt < 0) insertAt = op.to;
                if (insertAt > 0 && this.currentSong.lyrics[insertAt - 1] === '\n') insertAt -= 1;
                this.insertLyricWidget(content, insertAt, this.createDownbeatSpacer(op.extra, insertAt));
                return;
            }
            this.wrapLyricStretch(content, op.from, Math.max(op.from + 1, op.to), op.extra);
        });

        lines.forEach((line) => {
            const missing = 4 - line.beats.length;
            if (missing <= 0) return;
            const pos = this.getDomPositionForOffset(content, line.start);
            const wrap = pos?.node?.parentElement?.closest('.downbeat-line');
            if (!wrap) return;
            for (let i = 0; i < missing; i += 1) {
                wrap.appendChild(this.createDownbeatSpacer(base, line.end));
            }
        });

        this.beatModeGrid = { base, rtl };
    }

    openSectionChord(start, end) {
        if (this.playMode || this.ignoreAnnotationClick || this.draggingHandle) return;
        const sectionStart = this.clampOffset(start);
        const sectionEnd = this.clampOffset(end);
        if (sectionStart >= sectionEnd) return;

        const annotations = this.currentSong.annotations || [];
        const match = this.annotationForSection(sectionStart, sectionEnd, annotations.map((annotation, index) => ({
            ...annotation,
            index,
            pending: false
        })));
        this.openPendingEdit({
            type: match ? 'update' : 'create',
            index: match ? match.index : -1,
            start: sectionStart,
            end: sectionEnd,
            chord: match?.chord || ''
        });
    }

    renderAnnotatedLyrics() {
        const content = document.getElementById('lyricsContent');
        const lyrics = this.currentSong.lyrics;
        this.ensureSplits();
        this.ensureDownbeats();

        if (!lyrics) {
            content.textContent = '';
            this.positionLyricOverlays();
            return;
        }

        const equalized = this.currentSong.downbeatsEqualized === true;
        content.innerHTML = this.formatLyricHtml(lyrics, false);
        let beatBase = 0;
        if (equalized) {
            void content.offsetWidth;
            beatBase = this.measureNaturalBeatWidth(content);
            content.innerHTML = this.formatLyricHtml(lyrics, true);
        }
        const display = document.getElementById('lyricsDisplay');
        display?.classList.toggle('is-equalized', equalized);
        this.syncEqualizeButton();
        this.applyDownbeatEqualSpacing(content, beatBase);
        this.positionLyricOverlays();
        requestAnimationFrame(() => this.positionLyricOverlays());
    }

    getLyricLineHeight(el) {
        if (!el) return 22;
        const style = getComputedStyle(el);
        const fontSize = parseFloat(style.fontSize) || 16;
        const lh = style.lineHeight;
        if (lh.endsWith('px')) {
            const px = parseFloat(lh);
            return px > 0 ? px : fontSize * 3.4;
        }
        const numeric = parseFloat(lh);
        if (lh !== 'normal' && Number.isFinite(numeric) && numeric > 0) {
            return numeric * fontSize;
        }
        return fontSize * 3.4;
    }

    getLyricTextHeight(el) {
        const style = getComputedStyle(el);
        const fontSize = parseFloat(style.fontSize) || 16;
        try {
            const canvas = this._lyricMetricsCanvas || (this._lyricMetricsCanvas = document.createElement('canvas'));
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.font = style.font;
                const metrics = ctx.measureText('آیهگیپHg');
                const ascent = metrics.actualBoundingBoxAscent || 0;
                const descent = metrics.actualBoundingBoxDescent || 0;
                const measured = ascent + descent;
                if (measured >= fontSize * 0.7) return measured;
            }
        } catch {
            // fall through to font-size
        }
        return fontSize * 1.15;
    }

    usableOverlayRects(rects, lineHeight, rootRect) {
        const maxH = Math.max(lineHeight * 1.5, lineHeight + 8);
        return [...rects].filter((rect) => (
            rect.width >= 1
            && rect.height >= 2
            && rect.height <= maxH
            && rect.bottom >= rootRect.top - 1
            && rect.top <= rootRect.bottom + 1
        ));
    }

    normalizeOverlayBox(box, lineHeight, textHeight = lineHeight) {
        if (!box) return null;
        const height = box.height || textHeight;
        if (height > lineHeight * 1.5) {
            const extra = Math.max(0, lineHeight - textHeight);
            return { left: box.left, top: box.top + extra / 2, height: textHeight };
        }
        if (height > textHeight * 1.25) {
            const extra = height - textHeight;
            return { left: box.left, top: box.top + extra / 2, height: textHeight };
        }
        if (height < textHeight * 0.75) {
            const mid = box.top + height / 2;
            return { left: box.left, top: mid - textHeight / 2, height: textHeight };
        }
        return { left: box.left, top: box.top, height: textHeight };
    }

    mergeOverlayRectsByLine(rects, lineHeight, textHeight = lineHeight) {
        const lines = [];
        rects.forEach((rect) => {
            const box = this.normalizeOverlayBox(rect, lineHeight, textHeight);
            if (!box || rect.width < 1) return;
            const mid = box.top + box.height / 2;
            const line = lines.find((entry) => Math.abs((entry.top + entry.height / 2) - mid) <= lineHeight * 0.45);
            const right = rect.left + rect.width;
            if (line) {
                line.left = Math.min(line.left, rect.left);
                line.right = Math.max(line.right, right);
                line.top = Math.min(line.top, box.top);
                line.height = textHeight;
            } else {
                lines.push({
                    left: rect.left,
                    right,
                    top: box.top,
                    height: textHeight
                });
            }
        });
        return lines.map((line) => ({
            left: line.left,
            width: line.right - line.left,
            top: line.top,
            height: line.height,
            bottom: line.top + line.height
        }));
    }

    measureRangeByCharacter(nodeRange, lineHeight, rootRect) {
        const node = nodeRange.startContainer;
        if (!node || node.nodeType !== Node.TEXT_NODE) {
            return [...nodeRange.getClientRects()]
                .filter((rect) => rect.width >= 1 && rect.height >= 2)
                .map((rect) => ({
                    left: rect.left,
                    width: rect.width,
                    top: rect.top,
                    height: Math.min(rect.height, lineHeight)
                }));
        }
        const probe = document.createRange();
        const rects = [];
        for (let i = nodeRange.startOffset; i < nodeRange.endOffset; i += 1) {
            probe.setStart(node, i);
            probe.setEnd(node, i + 1);
            const picked = this.usableOverlayRects(probe.getClientRects(), lineHeight, rootRect);
            if (picked.length) {
                rects.push(...picked);
                continue;
            }
            const union = probe.getBoundingClientRect();
            if (union.width >= 1 && union.height >= 2) {
                rects.push({
                    left: union.left,
                    width: union.width,
                    top: union.top,
                    height: Math.min(union.height, lineHeight)
                });
            }
        }
        return rects;
    }

    isDashLayoutNode(node) {
        const element = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
        return Boolean(element?.closest?.('.dash-break, .dash-break-nl'));
    }

    getSectionLineRects(start, end, lineHeight, textHeight = lineHeight) {
        const content = document.getElementById('lyricsContent');
        const range = this.getRangeForOffsets(start, end);
        if (!content || !range) return [];
        const rootRect = content.getBoundingClientRect();
        const fromRange = (nodeRange) => {
            const rects = this.usableOverlayRects(nodeRange.getClientRects(), lineHeight, rootRect);
            return rects.length ? rects : this.measureRangeByCharacter(nodeRange, lineHeight, rootRect);
        };

        const collected = [];
        const walker = this.createLyricWalker(content);
        let node;
        let sawNode = false;
        let measured = false;
        while ((node = walker.nextNode())) {
            if (!range.intersectsNode(node)) continue;
            sawNode = true;
            if (this.isDashLayoutNode(node)) continue;
            const startOff = node === range.startContainer ? range.startOffset : 0;
            const endOff = node === range.endContainer ? range.endOffset : node.textContent.length;
            if (startOff >= endOff) continue;
            const nodeRange = document.createRange();
            nodeRange.setStart(node, startOff);
            nodeRange.setEnd(node, endOff);
            collected.push(...fromRange(nodeRange));
            measured = true;
        }
        if (!measured) {
            if (sawNode) return [];
            collected.push(...fromRange(range));
        }
        const merged = this.mergeOverlayRectsByLine(collected, lineHeight, textHeight);
        return this.ensureLeadingLineRect(merged, start, end, lineHeight, textHeight);
    }

    ensureLeadingLineRect(rects, start, end, lineHeight, textHeight) {
        const lyrics = this.currentSong?.lyrics || '';
        const newline = lyrics.indexOf('\n', start);
        if (newline === -1 || newline <= start || newline >= end) return rects;
        const content = document.getElementById('lyricsContent');
        if (!content) return rects;
        const fromPos = this.getDomPositionForOffset(content, start);
        const toPos = this.getDomPositionForOffset(content, Math.max(start, newline - 1));
        if (this.isDashLayoutNode(fromPos?.node) || this.isDashLayoutNode(toPos?.node)) return rects;
        const from = this.getCaretRectForOffset(content, start);
        const to = this.getCaretRectForOffset(content, Math.max(start, newline - 1));
        let measured = [];
        if (from && to && Math.abs(from.top - to.top) <= lineHeight * 0.45) {
            const left = Math.min(from.left, to.left);
            const right = Math.max(from.left, to.left);
            if (right - left >= 1) {
                measured = [{
                    left,
                    width: right - left,
                    top: from.top,
                    height: from.height || textHeight
                }];
            }
        }
        if (!measured.length) {
            const newlinePos = this.getDomPositionForOffset(content, newline);
            if (this.isDashLayoutNode(newlinePos?.node)) return rects;
            const leadRange = this.getRangeForOffsets(start, newline);
            if (!leadRange) return rects;
            const rootRect = content.getBoundingClientRect();
            measured = this.usableOverlayRects(leadRange.getClientRects(), lineHeight, rootRect);
            if (!measured.length) {
                measured = this.measureRangeByCharacter(leadRange, lineHeight, rootRect);
            }
        }
        if (!measured.length) return rects;
        const lead = this.mergeOverlayRectsByLine(measured, lineHeight, textHeight);
        const extra = lead.filter((box) => !rects.some((rect) => (
            Math.abs(rect.top - box.top) <= lineHeight * 0.45
        )));
        return extra.length ? [...extra, ...rects] : rects;
    }

    getCaretRectForOffset(root, offset) {
        const pos = this.getDomPositionForOffset(root, offset);
        if (!pos) return null;

        const range = document.createRange();
        const rtl = getComputedStyle(root).direction === 'rtl';
        const rootRect = root.getBoundingClientRect();
        const lineHeight = this.getLyricLineHeight(root);
        const textHeight = this.getLyricTextHeight(root);
        const toCaret = (rect, left) => (
            this.normalizeOverlayBox({ left, top: rect.top, height: rect.height }, lineHeight, textHeight)
        );

        const pick = (start, end, edge) => {
            range.setStart(pos.node, start);
            range.setEnd(pos.node, end);
            const rects = this.usableOverlayRects(range.getClientRects(), lineHeight, rootRect);
            if (rects.length) {
                const rect = rects.reduce((a, b) => (a.height <= b.height ? a : b));
                const left = edge === 'end'
                    ? (rtl ? rect.left : rect.right)
                    : (rtl ? rect.right : rect.left);
                return toCaret(rect, left);
            }
            const union = range.getBoundingClientRect();
            if (
                union
                && union.height >= 2
                && union.bottom >= rootRect.top - 1
                && union.top <= rootRect.bottom + 1
                && (union.left !== 0 || union.top !== 0 || rootRect.left < 1)
            ) {
                const left = edge === 'end'
                    ? (rtl ? union.left : union.right)
                    : (rtl ? union.right : union.left);
                return toCaret({ top: union.top, height: Math.min(union.height, lineHeight) }, left);
            }
            return null;
        };

        if (pos.offset < pos.node.textContent.length) {
            const caret = pick(pos.offset, pos.offset + 1, 'start');
            if (caret) return caret;
        }
        if (pos.offset > 0) {
            const caret = pick(pos.offset - 1, pos.offset, 'end');
            if (caret) return caret;
        }

        const collapsed = pick(pos.offset, pos.offset, 'start');
        if (collapsed) return collapsed;
        return null;
    }

    bakeExportOverlay(el, caret, contentRect, { rtl = false, kind = 'downbeat' } = {}) {
        el.style.transform = 'none';
        const width = el.offsetWidth || el.getBoundingClientRect().width;
        const height = el.offsetHeight || el.getBoundingClientRect().height;
        let left = caret.left;
        let top = caret.top - height - (kind === 'chord' ? 2 : 1);
        if (kind === 'chord' && rtl) left -= width;
        if (kind === 'downbeat') left -= width / 2;
        el.style.left = `${left - contentRect.left}px`;
        el.style.top = `${top - contentRect.top}px`;
    }

    alignOverlay(overlay, content) {
        overlay.style.top = `${content.offsetTop}px`;
        overlay.style.left = `${content.offsetLeft}px`;
        overlay.style.width = `${content.offsetWidth}px`;
        overlay.style.height = `${content.offsetHeight}px`;
    }

    sectionLineBoxes(lineRects) {
        return [...lineRects]
            .filter((rect) => rect.width >= 1 && rect.height >= 1)
            .sort((a, b) => a.top - b.top || a.left - b.left);
    }

    splitEdgeForRect(rect, rtl, which) {
        const startEdge = rtl ? rect.left + (rect.width || 0) : rect.left;
        const endEdge = rtl ? rect.left : rect.left + (rect.width || 0);
        return which === 'start' ? startEdge : endEdge;
    }

    splitMarksForOffset(offset, sectionLayouts, rtl) {
        const placements = [];
        const add = (left, top, height) => {
            if (!Number.isFinite(left) || !Number.isFinite(top) || !(height > 0)) return;
            if (placements.some((entry) => Math.abs(entry.left - left) <= 2 && Math.abs(entry.top - top) <= 8)) {
                return;
            }
            placements.push({ left, top, height });
        };
        const ending = sectionLayouts.find((section) => section.end === offset);
        const starting = sectionLayouts.find((section) => section.start === offset);
        if (ending) {
            const boxes = this.sectionLineBoxes(ending.lineRects);
            const last = boxes[boxes.length - 1];
            if (last) add(this.splitEdgeForRect(last, rtl, 'end'), last.top, last.height);
        }
        if (starting) {
            const boxes = this.sectionLineBoxes(starting.lineRects);
            const first = boxes[0];
            if (first) add(this.splitEdgeForRect(first, rtl, 'start'), first.top, first.height);
        }
        if (!placements.length) {
            const content = document.getElementById('lyricsContent');
            const caret = content ? this.getCaretRectForOffset(content, offset) : null;
            if (caret) add(caret.left, caret.top, caret.height);
        }
        return placements;
    }

    positionSplitOverlays() {
        this.positionLyricOverlays();
    }

    positionLyricOverlays() {
        const sectionOverlay = document.getElementById('lyricSectionOverlay');
        const splitOverlay = document.getElementById('lyricSplitOverlay');
        if (this.sheetView) {
            if (sectionOverlay) sectionOverlay.replaceChildren();
            if (splitOverlay) splitOverlay.replaceChildren();
            return;
        }
        const content = document.getElementById('lyricsContent');
        if (sectionOverlay) sectionOverlay.replaceChildren();
        if (splitOverlay) splitOverlay.replaceChildren();
        if (!content || !this.currentSong?.lyrics) return;

        if (sectionOverlay) this.alignOverlay(sectionOverlay, content);
        if (splitOverlay) this.alignOverlay(splitOverlay, content);

        const contentRect = content.getBoundingClientRect();
        const rtl = getComputedStyle(content).direction === 'rtl';
        const exporting = document.getElementById('lyricsDisplay')?.classList.contains('is-export');
        const annotations = this.getDisplayAnnotations();
        const points = this.getSectionPoints();
        const lineHeight = this.getLyricLineHeight(content);
        const textHeight = this.getLyricTextHeight(content);

        const sectionLayouts = [];
        for (let i = 0; i < points.length - 1; i += 1) {
            const start = points[i];
            const end = points[i + 1];
            if (start >= end) continue;
            const annotation = this.annotationForSection(start, end, annotations);
            const fillColor = annotation
                ? (annotation.chord ? this.getChordFill(annotation.chord) : this.getPendingFill())
                : '';
            const lineRects = this.getSectionLineRects(start, end, lineHeight, textHeight);
            sectionLayouts.push({ start, end, annotation, fillColor, lineRects });

            if (sectionOverlay) {
                lineRects.forEach((rect) => {
                    if (rect.width < 1 || rect.height < 1) return;
                    const fill = document.createElement('div');
                    fill.className = 'lyric-section-fill';
                    fill.dataset.start = String(start);
                    fill.dataset.end = String(end);
                    if (annotation?.pending) fill.classList.add('pending');
                    if (fillColor) fill.style.backgroundColor = fillColor;
                    fill.style.left = `${rect.left - contentRect.left}px`;
                    fill.style.width = `${rect.width}px`;
                    fill.style.height = `${rect.height + 4}px`;
                    fill.style.top = `${rect.top - contentRect.top - 2}px`;
                    sectionOverlay.appendChild(fill);
                });
            }
        }

        const vocalTops = [];
        sectionLayouts.forEach((section) => {
            vocalTops.push(...this.vocalRowTopsForSection(section, lineHeight));
        });
        const rowHasLetters = (top) => vocalTops.some((rowTop) => Math.abs(rowTop - top) <= lineHeight * 0.4);

        sectionLayouts.forEach((section) => {
            if (!splitOverlay || !section.annotation?.chord) return;
            this.placeChordLabelsForSection({
                content,
                contentRect,
                lineRects: section.lineRects,
                start: section.start,
                end: section.end,
                lineHeight,
                annotation: section.annotation,
                fillColor: section.fillColor,
                rtl,
                exporting,
                rowHasLetters
            });
        });

        if (splitOverlay) {
            this.packChordLabels(splitOverlay, rtl);
            this.keepChordLabelsInView(splitOverlay);
        }

        if (!splitOverlay) return;
        const draggingTo = this.draggingSplit?.to;
        this.getSplits().forEach((offset) => {
            this.splitMarksForOffset(offset, sectionLayouts, rtl).forEach((mark) => {
                const line = document.createElement('span');
                line.className = 'lyric-split';
                if (draggingTo === offset) line.classList.add('dragging');
                line.dataset.offset = String(offset);
                line.setAttribute('aria-hidden', 'true');
                line.style.left = `${mark.left - contentRect.left}px`;
                line.style.top = `${mark.top - contentRect.top}px`;
                line.style.height = `${mark.height}px`;
                splitOverlay.appendChild(line);
            });
        });
        const draggingDownbeatTo = this.draggingDownbeat?.to;
        const lyrics = this.currentSong.lyrics || '';
        const fillerRanges = this.currentSong.downbeatsEqualized
            ? this.getEqualizeBarRanges().filter((range) => this.isBeatModeFillerRange(range.start, range.end))
            : [];
        this.getDownbeats().forEach((offset) => {
            if (lyrics[offset] === '_') return;
            if (fillerRanges.some((range) => offset >= range.start && offset < range.end)) return;
            const caret = this.getCaretRectForOffset(content, offset);
            if (!caret) return;
            const mark = document.createElement('span');
            mark.className = 'lyric-downbeat';
            if (draggingDownbeatTo === offset) mark.classList.add('dragging');
            mark.dataset.offset = String(offset);
            mark.setAttribute('aria-hidden', 'true');
            mark.textContent = "'";
            mark.style.left = `${caret.left - contentRect.left}px`;
            mark.style.top = `${caret.top - contentRect.top}px`;
            splitOverlay.appendChild(mark);
            if (exporting) this.bakeExportOverlay(mark, caret, contentRect, { kind: 'downbeat' });
        });
        this.drawBeatModeGridMarks(splitOverlay, content, contentRect);
    }

    drawBeatModeGridMarks(splitOverlay, content, contentRect) {
        if (!this.currentSong?.downbeatsEqualized || this.lyricLayerHidden('downbeats')) return;
        const base = this.beatModeGrid?.base;
        if (!(base > 0)) return;
        const rtl = this.beatModeGrid.rtl;
        const sign = rtl ? -1 : 1;
        content.querySelectorAll('.downbeat-line:not(.is-beat-filler)').forEach((lineEl) => {
            const firstOffset = Number(lineEl.dataset.beatFirst);
            const beatCount = Number(lineEl.dataset.beatCount);
            if (!Number.isFinite(firstOffset) || beatCount >= 4) return;
            const firstCaret = this.getCaretRectForOffset(content, firstOffset);
            if (!firstCaret) return;
            const rowMarks = [...splitOverlay.querySelectorAll('.lyric-downbeat')].filter((mark) => {
                const top = parseFloat(mark.style.top) || 0;
                return Math.abs(top - (firstCaret.top - contentRect.top)) <= 8;
            });
            for (let i = 0; i < 4; i += 1) {
                const x = firstCaret.left + i * base * sign;
                const taken = rowMarks.some((mark) => {
                    const left = contentRect.left + (parseFloat(mark.style.left) || 0);
                    return Math.abs(left - x) <= 8;
                });
                if (taken) continue;
                const mark = document.createElement('span');
                mark.className = 'lyric-downbeat lyric-downbeat-grid';
                mark.setAttribute('aria-hidden', 'true');
                mark.textContent = "'";
                mark.style.left = `${x - contentRect.left}px`;
                mark.style.top = `${firstCaret.top - contentRect.top}px`;
                splitOverlay.appendChild(mark);
                if (document.getElementById('lyricsDisplay')?.classList.contains('is-export')) {
                    this.bakeExportOverlay(mark, { left: x, top: firstCaret.top }, contentRect, { kind: 'downbeat' });
                }
            }
        });
    }

    packChordLabels(splitOverlay, rtl) {
        const labels = [...splitOverlay.querySelectorAll('.chord-label:not(.on-text)')]
            .sort((a, b) => {
                const aBox = a.getBoundingClientRect();
                const bBox = b.getBoundingClientRect();
                if (Math.abs(aBox.top - bBox.top) > 10) return aBox.top - bBox.top;
                return rtl ? bBox.right - aBox.right : aBox.left - bBox.left;
            });
        if (labels.length < 2) return;

        const gap = 4;
        const lineTol = 10;
        const lines = [];
        labels.forEach((label) => {
            const top = label.getBoundingClientRect().top;
            const line = lines.find((entry) => Math.abs(entry.top - top) <= lineTol);
            if (line) line.labels.push(label);
            else lines.push({ top, labels: [label] });
        });

        const minLeft = (document.getElementById('lyricsDisplay') || splitOverlay)
            .getBoundingClientRect().left + 2;

        lines.forEach((line) => {
            if (rtl) {
                let prevLeft = Infinity;
                line.labels.forEach((label) => {
                    const rect = label.getBoundingClientRect();
                    const overlap = rect.right - (prevLeft - gap);
                    if (overlap > 0.5) {
                        const room = rect.left - minLeft;
                        if (room > 0.5) {
                            label.style.left = `${(parseFloat(label.style.left) || 0) - Math.min(overlap, room)}px`;
                        }
                    }
                    prevLeft = label.getBoundingClientRect().left;
                });
                return;
            }
            let prevRight = -Infinity;
            line.labels.forEach((label) => {
                const rect = label.getBoundingClientRect();
                const overlap = (prevRight + gap) - rect.left;
                if (overlap > 0.5) {
                    label.style.left = `${(parseFloat(label.style.left) || 0) + overlap}px`;
                }
                prevRight = label.getBoundingClientRect().right;
            });
        });
    }

    keepChordLabelsInView(splitOverlay) {
        const bounds = (document.getElementById('lyricsDisplay') || splitOverlay).getBoundingClientRect();
        if (!(bounds.width > 0)) return;
        splitOverlay.querySelectorAll('.chord-label:not(.on-text)').forEach((label) => {
            const box = label.getBoundingClientRect();
            let shift = 0;
            if (box.left < bounds.left + 2) shift += (bounds.left + 2) - box.left;
            if (box.right + shift > bounds.right - 2) shift -= (box.right + shift) - (bounds.right - 2);
            if (Math.abs(shift) > 0.5) {
                label.style.left = `${(parseFloat(label.style.left) || 0) + shift}px`;
            }
        });
    }

    keepRtlLabelOnCard(label, rect, contentRect) {
        const bounds = document.getElementById('lyricsDisplay')?.getBoundingClientRect();
        if (!bounds || bounds.width <= 0) return;
        const box = label.getBoundingClientRect();
        if (box.left >= bounds.left + 2) return;
        label.style.left = `${rect.left - contentRect.left}px`;
        label.style.transform = 'translateY(calc(-100% - 2px))';
    }

    placeChordLabelsForSection({
        content,
        contentRect,
        lineRects,
        start,
        end,
        lineHeight,
        annotation,
        fillColor,
        rtl,
        exporting,
        rowHasLetters
    }) {
        const splitOverlay = document.getElementById('lyricSplitOverlay');
        if (!splitOverlay) return;
        const sourceLines = this.sourceLinesInRange(start, end);
        const rects = [...lineRects]
            .filter((rect) => rect.width >= 1 && rect.height >= 1)
            .sort((a, b) => a.top - b.top || a.left - b.left);
        const isNewVisualLine = (rect, next) => (
            Boolean(next) && next.top > rect.top + rect.height * 0.4
        );
        let lineIndex = 0;
        rects.forEach((rect, index) => {
            const next = rects[index + 1];
            const remainingRects = rects.length - index;
            while (
                lineIndex < sourceLines.length - 1
                && (sourceLines.length - lineIndex) > remainingRects
            ) {
                lineIndex += 1;
            }
            const line = sourceLines[lineIndex];
            if (!line) return;
            const onText = !rowHasLetters?.(rect.top)
                && (line.spaceOnly || sourceLines.some((entry) => entry.spaceOnly));
            const edge = rtl ? rect.left + (rect.width || 0) : rect.left;
            const label = document.createElement('span');
            label.className = onText ? 'chord-label on-text' : 'chord-label';
            label.dir = 'ltr';
            label.dataset.start = String(start);
            label.dataset.end = String(end);
            label.textContent = this.displayChord(annotation.chord);
            if (!onText) {
                label.style.backgroundColor = exporting && annotation.chord
                    ? this.mixWithSurface(this.getChordColor(annotation.chord), 0.22)
                    : fillColor;
            }
            if (onText) {
                label.style.left = `${rect.left - contentRect.left}px`;
                label.style.top = `${rect.top - contentRect.top - 2}px`;
                label.style.width = `${rect.width}px`;
                label.style.height = `${rect.height + 4}px`;
                label.style.transform = 'none';
            } else {
                label.style.left = `${edge - contentRect.left}px`;
                label.style.top = `${rect.top - contentRect.top}px`;
            }
            splitOverlay.appendChild(label);
            if (!onText) {
                const caret = { left: edge, top: rect.top, height: rect.height };
                if (exporting) {
                    this.bakeExportOverlay(label, caret, contentRect, { rtl, kind: 'chord' });
                } else {
                    label.style.transform = rtl
                        ? 'translate(-100%, calc(-100% - 2px))'
                        : 'translateY(calc(-100% - 2px))';
                    this.keepRtlLabelOnCard(label, rect, contentRect);
                }
            }
            if (isNewVisualLine(rect, next) && (sourceLines.length - lineIndex) > (rects.length - index - 1)) {
                lineIndex += 1;
            }
        });
    }

    formatLyricHtml(text, flatten) {
        if (!text) return '';
        if (flatten == null) flatten = this.currentSong?.downbeatsEqualized === true;
        return text.split(/\n?(_+)\n?/).map((part) => {
            if (!part) return '';
            if (/^_+$/.test(part)) {
                return this.melodyBreakHtml(part);
            }
            const display = flatten ? part.replace(/\n/g, ' ') : part;
            return this.formatDashAndParenHtml(display);
        }).join('');
    }

    formatDashAndParenHtml(text) {
        if (!text) return '';
        const lines = text.split('\n');
        let inParen = false;
        return lines.map((line, index) => {
            const startedInParen = inParen;
            let body;
            let isParenLine = false;
            if (this.isDashOnlyLine(line)) {
                inParen = false;
                body = `<span class="dash-break">${this.escapeHtml(line)}</span>`;
            } else {
                const wrapped = this.wrapParenRunsOnLine(line, inParen);
                inParen = wrapped.inParen;
                isParenLine = startedInParen || this.lineHasParen(line);
                body = isParenLine ? `<span class="paren-line">${wrapped.html}</span>` : wrapped.html;
            }
            if (index === lines.length - 1) return body;
            const next = lines[index + 1];
            const hideBreak = this.isDashOnlyLine(line)
                || isParenLine
                || this.isDashOnlyLine(next)
                || this.lineHasParen(next)
                || inParen;
            return hideBreak ? `${body}<span class="dash-break-nl">\n</span>` : `${body}\n`;
        }).join('');
    }

    wrapParenRunsOnLine(line, inParen) {
        let html = '';
        let inside = Boolean(inParen);
        let buf = '';
        const flush = (asParen) => {
            if (!buf) return;
            const escaped = this.escapeHtml(buf);
            html += asParen ? `<span class="lyric-paren">${escaped}</span>` : escaped;
            buf = '';
        };
        for (const char of line) {
            if (char === '(' && !inside) {
                flush(false);
                inside = true;
                buf = '(';
            } else if ((char === ')' || char === '）') && inside) {
                buf += char;
                flush(true);
                inside = false;
            } else {
                buf += char;
            }
        }
        flush(inside);
        return { html, inParen: inside };
    }

    melodyBreakHtml(source) {
        return `<span class="melody-break" title="Melody">` +
            `<span class="melody-break-mark" aria-hidden="true">` +
            `<span class="melody-break-line"></span>` +
            `<span class="melody-note">♩</span>` +
            `<span class="melody-note">♩</span>` +
            `<span class="melody-note">♩</span>` +
            `<span class="melody-break-line"></span>` +
            `</span>` +
            `<span class="melody-break-source">${this.escapeHtml(source)}</span>` +
            `</span>`;
    }

    isArabicLetter(char) {
        if (!char) return false;
        const code = char.charCodeAt(0);
        if (code === 0x0640) return true;
        return (code >= 0x0621 && code <= 0x063F)
            || (code >= 0x0641 && code <= 0x064A)
            || (code >= 0x0671 && code <= 0x06D3);
    }

    isArabicTransparent(char) {
        if (!char) return false;
        const code = char.charCodeAt(0);
        return (code >= 0x064B && code <= 0x065F)
            || code === 0x0670
            || (code >= 0x06D6 && code <= 0x06ED);
    }

    isArabicNonJoining(char) {
        if (!char) return false;
        const code = char.charCodeAt(0);
        return code === 0x0621 || code === 0x0674;
    }

    // Alef, dal, reh, waw, and similar letters never connect to the next letter.
    isArabicRightJoining(char) {
        if (!char) return false;
        return /[\u0622-\u0625\u0627\u0629\u062F-\u0632\u0648\u0671-\u0673\u0675-\u0677\u0688-\u0699\u06C0\u06C2-\u06CB\u06CF\u06D2\u06D3\u06D5]/.test(char);
    }

    canJoinForward(char) {
        return this.isArabicLetter(char) && !this.isArabicNonJoining(char) && !this.isArabicRightJoining(char);
    }

    canJoinBackward(char) {
        return this.isArabicLetter(char) && !this.isArabicNonJoining(char);
    }

    adjacentJoiningChar(text, index, direction) {
        const step = direction < 0 ? -1 : 1;
        for (let i = index + step; i >= 0 && i < text.length; i += step) {
            if (this.isArabicTransparent(text[i])) continue;
            return text[i];
        }
        return '';
    }

    shouldJoinArabic(left, right) {
        return this.canJoinForward(left) && this.canJoinBackward(right);
    }

    joinClasses(lyrics, start, end, text) {
        if (!text) return '';
        const prev = this.adjacentJoiningChar(lyrics, start, -1);
        const next = this.adjacentJoiningChar(lyrics, end - 1, 1);
        const first = this.adjacentJoiningChar(text, -1, 1);
        const last = this.adjacentJoiningChar(text, text.length, -1);
        let classes = '';
        if (this.shouldJoinArabic(prev, first)) {
            classes += ' joins-prev';
        }
        if (this.shouldJoinArabic(last, next)) {
            classes += ' joins-next';
        }
        return classes;
    }

    clampOffset(value) {
        const length = this.currentSong.lyrics.length;
        return Math.max(0, Math.min(length, value));
    }

    isLabelNode(node) {
        const element = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        return Boolean(element && element.closest && element.closest('.chord-label, .melody-break-mark, .downbeat-spacer'));
    }

    createLyricWalker(root) {
        return document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) => {
                if (!node.textContent || this.isLabelNode(node)) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        });
    }

    getLyricOffsetFromPoint(x, y) {
        const content = document.getElementById('lyricsContent');
        let range = null;

        if (document.caretRangeFromPoint) {
            range = document.caretRangeFromPoint(x, y);
        } else if (document.caretPositionFromPoint) {
            const position = document.caretPositionFromPoint(x, y);
            if (position) {
                range = document.createRange();
                range.setStart(position.offsetNode, position.offset);
            }
        }

        if (!range || !content.contains(range.startContainer)) {
            return this.nearestOffsetFromPoint(x, y);
        }

        if (this.isLabelNode(range.startContainer)) {
            const startEl = range.startContainer.parentElement;
            const annotation = startEl?.closest('.chord-annotation');
            if (annotation) {
                const index = Number(annotation.getAttribute('data-index'));
                const match = this.getDisplayAnnotations().find(a => a.index === index) ||
                    this.getDisplayAnnotations().find(a => a.pending);
                if (match) {
                    return this.draggingHandle === 'start' ? match.start : match.end;
                }
            }
            const melody = startEl?.closest('.melody-break');
            if (melody) {
                return this.nearestOffsetFromPoint(x, y);
            }
        }

        if (range.startContainer.parentElement?.closest('.downbeat-spacer')) {
            return this.nearestOffsetFromPoint(x, y);
        }

        return this.getLyricOffset(content, range.startContainer, range.startOffset);
    }

    nearestOffsetFromPoint(x, y) {
        const content = document.getElementById('lyricsContent');
        const walker = this.createLyricWalker(content);
        let best = 0;
        let bestDistance = Infinity;
        let running = 0;
        let node;

        while ((node = walker.nextNode())) {
            const length = node.textContent.length;
            for (let i = 0; i <= length; i++) {
                const probe = document.createRange();
                probe.setStart(node, i);
                probe.setEnd(node, i);
                const rect = probe.getBoundingClientRect();
                if (!rect.width && !rect.height && i < length) continue;
                const dx = x - rect.left;
                const dy = y - (rect.top + rect.height / 2);
                const distance = dx * dx + dy * dy;
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = running + i;
                }
            }
            running += length;
        }

        return best;
    }

    getLyricOffset(root, targetNode, targetOffset) {
        if (targetNode === root) {
            let offset = 0;
            const children = Array.from(root.childNodes);
            for (let i = 0; i < Math.min(targetOffset, children.length); i++) {
                offset += this.lyricTextLength(children[i]);
            }
            return offset;
        }

        const walker = this.createLyricWalker(root);
        let offset = 0;
        let node;
        while ((node = walker.nextNode())) {
            if (node === targetNode) {
                return offset + targetOffset;
            }
            offset += node.textContent.length;
        }
        return offset;
    }

    lyricTextLength(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            return this.isLabelNode(node) ? 0 : node.textContent.length;
        }
        if (this.isLabelNode(node)) return 0;
        let total = 0;
        node.childNodes.forEach(child => {
            total += this.lyricTextLength(child);
        });
        return total;
    }

    getRangeForOffsets(start, end) {
        const content = document.getElementById('lyricsContent');
        const startPos = this.getDomPositionForOffset(content, start);
        const endPos = this.getDomPositionForOffset(content, end);
        if (!startPos || !endPos) return null;

        const range = document.createRange();
        range.setStart(startPos.node, startPos.offset);
        range.setEnd(endPos.node, endPos.offset);
        return range;
    }

    getDomPositionForOffset(root, targetOffset) {
        const walker = this.createLyricWalker(root);
        let offset = 0;
        let node;
        let last = null;

        while ((node = walker.nextNode())) {
            last = node;
            const length = node.textContent.length;
            if (offset + length > targetOffset) {
                return { node, offset: targetOffset - offset };
            }
            offset += length;
        }

        if (last) {
            return { node: last, offset: last.textContent.length };
        }
        return null;
    }

    handleTextSelection() {
        return;
    }

    openPendingEdit(pending) {
        this.pendingEdit = pending;
        const preview = this.currentSong.lyrics.substring(pending.start, pending.end);

        document.getElementById('chordModalTitle').textContent =
            pending.type === 'update' ? 'Edit Chord' : 'Add Chord';
        document.querySelector('.selected-text-preview').textContent = `"${preview}"`;
        document.getElementById('chordInput').value = this.displayChord(pending.chord || '');
        document.getElementById('removeChordBtn').hidden = pending.type !== 'update';
        document.getElementById('chordModal').classList.add('active');
        document.getElementById('annotationView').classList.add('sheet-open');

        this.updateChordSuggestions();
        this.updateChordColorButton();
        this.renderAnnotationView();
        this.scrollSelectionIntoView();

        const isTouch = window.matchMedia('(pointer: coarse)').matches;
        if (!isTouch) {
            setTimeout(() => document.getElementById('chordInput').focus(), 50);
        }
    }

    updatePendingPreview() {
        if (!this.pendingEdit) return;
        const preview = this.currentSong.lyrics.substring(this.pendingEdit.start, this.pendingEdit.end);
        document.querySelector('.selected-text-preview').textContent = `"${preview}"`;
    }

    scrollSelectionIntoView() {
        if (!this.pendingEdit) return;
        const range = this.getRangeForOffsets(this.pendingEdit.start, this.pendingEdit.end);
        if (!range) return;
        const rect = range.getBoundingClientRect();
        const sheet = document.querySelector('.modal-content');
        const sheetHeight = sheet ? sheet.getBoundingClientRect().height : 260;
        const limit = window.innerHeight - sheetHeight - 24;
        if (rect.bottom > limit) {
            window.scrollBy({ top: rect.bottom - limit, behavior: 'smooth' });
        } else if (rect.top < 120) {
            window.scrollBy({ top: rect.top - 120, behavior: 'smooth' });
        }
    }

    adjustSelectionFromPoint(x, y) {
        if (!this.pendingEdit || !this.draggingHandle) return;

        const offset = this.clampOffset(this.getLyricOffsetFromPoint(x, y));
        let { start, end } = this.pendingEdit;

        if (this.draggingHandle === 'start') {
            start = Math.min(offset, end - 1);
        } else {
            end = Math.max(offset, start + 1);
        }

        if (start === this.pendingEdit.start && end === this.pendingEdit.end) return;

        this.pendingEdit.start = start;
        this.pendingEdit.end = end;
        this.renderAnnotatedLyrics();
        this.updatePendingPreview();
        this.positionHandles();
    }

    positionHandles() {
        const startHandle = document.getElementById('startHandle');
        const endHandle = document.getElementById('endHandle');
        if (startHandle) startHandle.hidden = true;
        if (endHandle) endHandle.hidden = true;
    }

    closeChordModal() {
        this.setChordColorPaletteOpen(false);
        document.getElementById('chordModal').classList.remove('active');
        document.getElementById('annotationView').classList.remove('sheet-open');
        document.getElementById('removeChordBtn').hidden = true;
        this.pendingEdit = null;
        this.draggingHandle = null;
        document.getElementById('lyricsDisplay').classList.remove('dragging');
        document.getElementById('startHandle').classList.remove('dragging');
        document.getElementById('endHandle').classList.remove('dragging');

        if (this.currentView === 'annotation' && this.currentSong) {
            this.renderAnnotationView();
        } else {
            document.getElementById('startHandle').hidden = true;
            document.getElementById('endHandle').hidden = true;
        }
    }

    saveChord() {
        const chord = this.displayChord(document.getElementById('chordInput').value.trim());
        if (!chord) {
            alert('Please enter a chord');
            return;
        }
        if (!this.pendingEdit) return;

        const start = this.pendingEdit.start;
        const end = this.pendingEdit.end;
        if (start >= end) {
            alert('Select some text for this chord');
            return;
        }

        if (this.pendingEdit.color) {
            if (!this.currentSong.chordColors) this.currentSong.chordColors = {};
            this.currentSong.chordColors[this.chordColorKey(chord)] = this.pendingEdit.color;
        }
        this.chordColors[chord] = this.getChordColor(chord);
        this.recordRecentChord(chord);

        let next = (this.currentSong.annotations || []).map(annotation => ({ ...annotation }));

        if (this.pendingEdit.type === 'update' && this.pendingEdit.index >= 0) {
            next[this.pendingEdit.index] = { chord, start, end };
        } else {
            next.push({ chord, start, end });
        }

        next = this.resolveOverlaps(next, this.pendingEdit.type === 'update' ? this.pendingEdit.index : next.length - 1);
        next = this.snapAnnotationsToSections(next);

        this.commitAnnotations(next);
        this.closeChordModal();
    }

    resolveOverlaps(annotations, keepIndex) {
        const kept = annotations[keepIndex];
        return annotations.filter((annotation, index) => {
            if (index === keepIndex) return true;
            return !(annotation.start < kept.end && kept.start < annotation.end);
        });
    }

    removePendingChord() {
        if (!this.pendingEdit || this.pendingEdit.type !== 'update') return;
        const next = (this.currentSong.annotations || []).filter((_, index) => index !== this.pendingEdit.index);
        this.commitAnnotations(next);
        this.closeChordModal();
    }

    editAnnotation(element) {
        if (this.ignoreAnnotationClick || this.draggingHandle) return;

        const index = Number(element.getAttribute('data-index'));
        if (Number.isNaN(index) || index < 0) return;

        const annotation = this.currentSong.annotations[index];
        if (!annotation) return;

        this.openPendingEdit({
            type: 'update',
            index,
            start: annotation.start,
            end: annotation.end,
            chord: annotation.chord
        });
    }

    buildChordCatalog() {
        const chords = [];
        this.rootLetters.forEach(letter => {
            ['', 'b', '#'].forEach(accidental => {
                this.chordQualities.forEach(quality => {
                    chords.push(`${letter}${accidental}${quality}`);
                });
            });
        });
        return chords;
    }

    parseChordRoot(chord) {
        return MusicTheory.parseChordRoot(chord);
    }

    displayChord(chord) {
        return MusicTheory.formatChordDisplay(chord);
    }

    transposeChordName(chord, semitones, targetKey) {
        return MusicTheory.transposeChordName(chord, semitones, targetKey);
    }

    transposeScale(scale, semitones) {
        return MusicTheory.transposeScale(scale, semitones);
    }

    isMinorScale(scale) {
        return MusicTheory.isMinorScale(scale);
    }

    toggleScaleQuality(scale) {
        return MusicTheory.toggleScaleQuality(scale);
    }

    getScaleMode() {
        const scale = MusicTheory.normalizePreferredScale(this.currentSong?.scale || '');
        if (scale) return MusicTheory.isMinorScale(scale) ? 'minor' : 'major';
        return this.currentSong?.scaleMode === 'minor' ? 'minor' : 'major';
    }

    areChordsLocked() {
        return Boolean(this.currentSong?.chordsLocked);
    }

    updateLockChordsButton() {
        const button = document.getElementById('lockChordsBtn');
        if (!button) return;
        const locked = this.areChordsLocked();
        button.classList.toggle('active', locked);
        button.setAttribute('aria-pressed', locked ? 'true' : 'false');
        button.textContent = locked ? 'Chords locked' : 'Lock chords';
    }

    toggleChordsLock() {
        if (!this.currentSong) return;
        this.currentSong.chordsLocked = !this.areChordsLocked();
        this.updateLockChordsButton();
        this.persistCurrentSong();
    }

    updateScaleModeButton() {
        const majorBtn = document.getElementById('scaleMajorBtn');
        const minorBtn = document.getElementById('scaleMinorBtn');
        if (!majorBtn || !minorBtn) return;
        const isMinor = this.getScaleMode() === 'minor';
        majorBtn.classList.toggle('active', !isMinor);
        minorBtn.classList.toggle('active', isMinor);
        majorBtn.setAttribute('aria-pressed', isMinor ? 'false' : 'true');
        minorBtn.setAttribute('aria-pressed', isMinor ? 'true' : 'false');
    }

    setScaleMode(mode) {
        if (!this.currentSong) return;
        const wantMinor = mode === 'minor';
        if (this.getScaleMode() === (wantMinor ? 'minor' : 'major')) return;
        const current = MusicTheory.normalizePreferredScale(this.currentSong.scale);
        if (!current) {
            this.currentSong.scaleMode = wantMinor ? 'minor' : 'major';
            this.populateScaleSelect();
            this.updateScaleModeButton();
            this.persistCurrentSong();
            return;
        }
        const next = MusicTheory.toggleScaleQuality(current);
        if (!next || next === current) return;
        if (this.areChordsLocked()) {
            this.currentSong.scale = next;
            this.populateScaleSelect();
            document.getElementById('songScale').value = next;
            this.updateScaleModeButton();
            this.persistCurrentSong();
            return;
        }
        this.applyKeyTransposition(0, next);
    }

    changeSongKey(nextScaleRaw) {
        if (!this.currentSong) return;
        this.closeChordModal();
        const current = MusicTheory.normalizePreferredScale(this.currentSong.scale);
        const next = MusicTheory.normalizePreferredScale(nextScaleRaw);
        if (!next) {
            this.currentSong.scale = '';
            this.populateScaleSelect();
            this.updateScaleModeButton();
            this.persistCurrentSong();
            return;
        }
        if (this.areChordsLocked() || !current) {
            this.currentSong.scale = next;
            this.currentSong.scaleMode = MusicTheory.isMinorScale(next) ? 'minor' : 'major';
            this.populateScaleSelect();
            document.getElementById('songScale').value = next;
            this.updateScaleModeButton();
            this.persistCurrentSong();
            return;
        }
        const semitones = MusicTheory.scaleInterval(current, next);
        this.applyKeyTransposition(semitones, next);
    }

    applyKeyTransposition(semitones, targetScale) {
        const target = MusicTheory.normalizePreferredScale(targetScale);
        const nextAnnotations = (this.currentSong.annotations || []).map((annotation) => ({
            ...annotation,
            chord: MusicTheory.transposeChordName(annotation.chord, semitones || 0, target)
        }));
        if (Array.isArray(this.currentSong.recentChords)) {
            this.currentSong.recentChords = this.currentSong.recentChords.map((chord) =>
                MusicTheory.transposeChordName(chord, semitones || 0, target)
            );
        }
        this.currentSong.scale = target;
        this.commitAnnotations(nextAnnotations);
        this.renderAnnotationView();
    }

    transposeSong(semitones) {
        if (!this.currentSong || !semitones) return;
        this.closeChordModal();
        const current = MusicTheory.normalizePreferredScale(this.currentSong.scale);
        if (!current) {
            const nextAnnotations = (this.currentSong.annotations || []).map((annotation) => ({
                ...annotation,
                chord: MusicTheory.transposeChordName(annotation.chord, semitones)
            }));
            this.commitAnnotations(nextAnnotations);
            this.renderAnnotationView();
            return;
        }
        const nextScale = MusicTheory.transposeScale(current, semitones);
        this.applyKeyTransposition(semitones, nextScale);
    }

    getChordFamily(letter) {
        const upper = letter.toUpperCase();
        return this.allChords.filter(chord => this.parseChordRoot(chord)?.letter === upper);
    }

    filterChordsByInput(input) {
        const query = input.trim();
        if (!query) return [];

        const parsed = this.parseChordRoot(query);
        if (parsed && query.length === 1) {
            return this.getChordFamily(parsed.letter);
        }

        const lower = query.toLowerCase();
        return this.allChords.filter(chord => chord.toLowerCase().startsWith(lower));
    }

    updateChordSuggestions() {
        const input = document.getElementById('chordInput').value.trim();
        const parsed = this.parseChordRoot(input);
        const activeLetter = parsed ? parsed.letter : '';
        this.renderRecentChords(input);
        this.renderRootButtons(activeLetter, input);
        this.renderChordSuggestions(this.filterChordsByInput(input), input);
    }

    recordRecentChord(chord) {
        const name = (chord || '').trim();
        if (!name || !this.currentSong) return;
        const next = [
            name,
            ...(this.currentSong.recentChords || []).filter((item) => item.toLowerCase() !== name.toLowerCase())
        ];
        this.currentSong.recentChords = next.slice(0, 16);
    }

    getRecentSongChords() {
        const seen = new Set();
        const chords = [];
        const add = (chord) => {
            const name = (chord || '').trim();
            if (!name) return;
            const key = name.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            chords.push(name);
        };

        (this.currentSong?.recentChords || []).forEach(add);
        [...(this.currentSong?.annotations || [])]
            .filter((annotation) => annotation.chord)
            .sort((a, b) => b.start - a.start)
            .forEach((annotation) => add(annotation.chord));

        return chords.slice(0, 12);
    }

    renderRecentChords(selectedChord = '') {
        const row = document.getElementById('chordRecentRow');
        const container = document.getElementById('chordRecent');
        if (!row || !container) return;

        const chords = this.getRecentSongChords();
        container.innerHTML = '';
        row.hidden = chords.length === 0;
        chords.forEach((chord) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chord-suggestion recent';
            if (selectedChord && this.displayChord(chord).toLowerCase() === this.displayChord(selectedChord).toLowerCase()) {
                btn.classList.add('selected');
            }
            btn.textContent = this.displayChord(chord);
            btn.addEventListener('click', () => this.selectSuggestedChord(this.displayChord(chord), { apply: true }));
            container.appendChild(btn);
        });
    }

    renderRootButtons(activeLetter, selectedChord) {
        const container = document.getElementById('chordRoots');
        container.innerHTML = '';

        this.rootLetters.forEach(letter => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chord-suggestion root';
            if (activeLetter === letter) btn.classList.add('selected');
            btn.textContent = letter;
            btn.addEventListener('click', () => this.selectSuggestedChord(letter));
            container.appendChild(btn);
        });
    }

    renderChordSuggestions(chords, selectedChord = '') {
        const container = document.getElementById('chordSuggestions');
        container.innerHTML = '';

        chords.forEach(chord => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chord-suggestion';
            if (selectedChord && this.displayChord(chord).toLowerCase() === this.displayChord(selectedChord).toLowerCase()) {
                btn.classList.add('selected');
            }
            btn.textContent = this.displayChord(chord);
            btn.addEventListener('click', () => this.selectSuggestedChord(this.displayChord(chord)));
            container.appendChild(btn);
        });
    }

    selectSuggestedChord(chord, { apply = false } = {}) {
        document.getElementById('chordInput').value = chord;
        if (this.pendingEdit) this.pendingEdit.chord = chord;
        this.updateChordSuggestions();
        this.updateChordColorButton();
        this.renderAnnotatedLyrics();
        this.positionHandles();
        if (apply) this.saveChord();
    }

    deleteAllChords() {
        const annotations = this.currentSong?.annotations || [];
        if (!annotations.length) return;
        if (!confirm('Are you sure you want to delete all chords?')) return;

        this.pendingEdit = null;
        this.draggingHandle = null;
        document.getElementById('chordModal').classList.remove('active');
        document.getElementById('annotationView').classList.remove('sheet-open');
        document.getElementById('removeChordBtn').hidden = true;
        document.getElementById('lyricsDisplay').classList.remove('dragging');

        this.commitAnnotations([]);
        this.renderAnnotationView();
    }

    exportFilename(extension = 'jpg') {
        const name = MusicTheory.exportImageFilename(
            this.currentSong?.title,
            this.currentSong?.artist,
            this.currentSong?.scale
        );
        if (!extension || extension === 'jpg') return name;
        return name.replace(/\.jpg$/i, `.${extension}`);
    }

    isIosDevice() {
        const ua = navigator.userAgent || '';
        return /iPad|iPhone|iPod/.test(ua)
            || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    async saveExportBlob(blob, filename) {
        if (this.isIosDevice()) {
            const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
            try {
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                    await navigator.share({ files: [file], title: filename });
                    return;
                }
            } catch (error) {
                if (error && error.name === 'AbortError') return;
            }
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    }

    async exportLyricsImage() {
        const card = document.getElementById('lyricsDisplay');
        const button = document.getElementById('exportLyricsBtn');
        if (!card) {
            alert('Export is not available.');
            return;
        }

        const previousLabel = button.textContent;
        this.setExportButtonsBusy(true);
        button.textContent = 'Exporting…';

        try {
            if (document.fonts?.ready) {
                await document.fonts.ready;
            }
            const canvas = await this.captureLyricsCanvas(card);

            const blob = await new Promise((resolve, reject) => {
                canvas.toBlob((result) => {
                    if (result) resolve(result);
                    else reject(new Error('Could not create the image.'));
                }, 'image/jpeg', 0.92);
            });

            await this.saveExportBlob(blob, this.exportFilename());
        } catch (error) {
            console.error('Export failed:', error);
            alert('Could not export the lyrics image.');
        } finally {
            button.textContent = previousLabel;
            this.setExportButtonsBusy(false);
        }
    }

    setExportButtonsBusy(busy, videoLabel) {
        const imageBtn = document.getElementById('exportLyricsBtn');
        const videoBtn = document.getElementById('exportLyricsVideoBtn');
        const videoLength = document.getElementById('videoLength');
        const videoStill = document.getElementById('videoStill');
        const videoEndStill = document.getElementById('videoEndStill');
        if (imageBtn) {
            imageBtn.disabled = busy;
            if (!busy) imageBtn.textContent = 'Export image';
        }
        if (videoLength) videoLength.disabled = busy;
        if (videoStill) videoStill.disabled = busy;
        if (videoEndStill) videoEndStill.disabled = busy;
        if (videoBtn) {
            videoBtn.disabled = busy;
            if (busy && videoLabel) videoBtn.textContent = videoLabel;
            if (!busy) videoBtn.textContent = 'Export video';
        }
    }

    lyricVideoSpec() {
        const seconds = this.getVideoLengthSeconds();
        const durationMs = seconds * 1000;
        const holdStartMs = Math.min(this.getVideoStillSeconds() * 1000, durationMs);
        const holdEndMs = Math.min(
            this.getVideoEndStillSeconds() * 1000,
            Math.max(0, durationMs - holdStartMs)
        );
        return {
            width: 1080,
            height: 1920,
            fps: 30,
            durationMs,
            holdStartMs,
            holdEndMs,
            topPadRatio: 0.1,
            sidePadRatio: 0.06
        };
    }

    clampVideoLength(value, fallback = 60) {
        const seconds = parseInt(value, 10);
        if (!Number.isFinite(seconds)) return fallback;
        return Math.min(300, Math.max(3, seconds));
    }

    clampVideoStill(value, fallback = 7) {
        const seconds = parseInt(value, 10);
        if (!Number.isFinite(seconds)) return fallback;
        return Math.max(0, seconds);
    }

    normalizeVideoTiming(song) {
        if (!song) return;
        song.videoSeconds = this.clampVideoLength(song.videoSeconds, 60);
        song.videoStillSeconds = this.clampVideoStill(song.videoStillSeconds, 7);
        song.videoEndStillSeconds = this.clampVideoStill(song.videoEndStillSeconds, 7);
    }

    getVideoLengthSeconds() {
        const raw = parseInt(document.getElementById('videoLength')?.value, 10);
        return this.clampVideoLength(
            Number.isFinite(raw) ? raw : this.currentSong?.videoSeconds,
            60
        );
    }

    getVideoStillSeconds() {
        const raw = parseInt(document.getElementById('videoStill')?.value, 10);
        return this.clampVideoStill(
            Number.isFinite(raw) ? raw : this.currentSong?.videoStillSeconds,
            7
        );
    }

    getVideoEndStillSeconds() {
        const raw = parseInt(document.getElementById('videoEndStill')?.value, 10);
        return this.clampVideoStill(
            Number.isFinite(raw) ? raw : this.currentSong?.videoEndStillSeconds,
            7
        );
    }

    pickVideoMimeType() {
        if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
        return [
            'video/mp4;codecs=avc1.4D4028',
            'video/mp4;codecs=avc1.640028',
            'video/mp4',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
        ].find((type) => MediaRecorder.isTypeSupported(type)) || '';
    }

    async pickAacEncoderConfig() {
        if (typeof AudioEncoder === 'undefined' || typeof AudioEncoder.isConfigSupported !== 'function') {
            return null;
        }
        const config = {
            codec: 'mp4a.40.2',
            numberOfChannels: 2,
            sampleRate: 48000,
            bitrate: 64_000
        };
        try {
            const support = await AudioEncoder.isConfigSupported(config);
            if (support?.supported) return support.config || config;
        } catch {
            return null;
        }
        return null;
    }

    isAnnexBNal(data) {
        return data.length >= 4
            && data[0] === 0
            && data[1] === 0
            && (data[2] === 1 || (data[2] === 0 && data[3] === 1));
    }

    annexBToLengthPrefixed(data) {
        const nalus = [];
        let i = 0;
        while (i < data.length) {
            let naluStart = -1;
            if (i + 3 < data.length && data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 1) {
                naluStart = i + 3;
            } else if (i + 4 <= data.length && data[i] === 0 && data[i + 1] === 0 && data[i + 2] === 0 && data[i + 3] === 1) {
                naluStart = i + 4;
            }
            if (naluStart < 0) {
                i += 1;
                continue;
            }
            let next = data.length;
            for (let j = naluStart; j + 2 < data.length; j += 1) {
                if (data[j] === 0 && data[j + 1] === 0 && data[j + 2] === 1) {
                    next = j > naluStart && data[j - 1] === 0 ? j - 1 : j;
                    break;
                }
            }
            if (naluStart < next) nalus.push(data.subarray(naluStart, next));
            i = next;
        }
        const total = nalus.reduce((sum, nalu) => sum + 4 + nalu.length, 0);
        const out = new Uint8Array(total);
        let offset = 0;
        nalus.forEach((nalu) => {
            out[offset] = (nalu.length >>> 24) & 255;
            out[offset + 1] = (nalu.length >>> 16) & 255;
            out[offset + 2] = (nalu.length >>> 8) & 255;
            out[offset + 3] = nalu.length & 255;
            out.set(nalu, offset + 4);
            offset += 4 + nalu.length;
        });
        return out.length ? out : data;
    }

    readMp4DurationSeconds(buffer) {
        const bytes = new Uint8Array(buffer);
        const limit = Math.min(bytes.length - 32, 2_000_000);
        for (let i = 0; i < limit; i += 1) {
            if (bytes[i] !== 0x6d || bytes[i + 1] !== 0x76 || bytes[i + 2] !== 0x68 || bytes[i + 3] !== 0x64) continue;
            const view = new DataView(buffer, i + 4);
            if (view.getUint8(0) === 1) {
                const timescale = view.getUint32(20);
                const duration = view.getUint32(24) * 2 ** 32 + view.getUint32(28);
                return timescale ? duration / timescale : 0;
            }
            const timescale = view.getUint32(12);
            const duration = view.getUint32(16);
            return timescale ? duration / timescale : 0;
        }
        return 0;
    }

    async pickAvcEncoderConfig(width, height) {
        if (typeof VideoEncoder === 'undefined' || typeof VideoEncoder.isConfigSupported !== 'function') {
            return null;
        }
        if (typeof Mp4Muxer === 'undefined') return null;
        const codecs = [
            'avc1.4D4028',
            'avc1.640028',
            'avc1.420028',
            'avc1.4D001F',
            'avc1.42001E'
        ];
        const extras = [
            { hardwareAcceleration: 'prefer-software', latencyMode: 'quality', bitrate: 36_000_000 },
            { latencyMode: 'quality', bitrate: 36_000_000 },
            { hardwareAcceleration: 'prefer-software', bitrate: 24_000_000 },
            { bitrate: 24_000_000 }
        ];
        for (const codec of codecs) {
            for (const extra of extras) {
                const config = {
                    codec,
                    width,
                    height,
                    bitrate: 24_000_000,
                    framerate: 30,
                    avc: { format: 'avc' },
                    ...extra
                };
                try {
                    const support = await VideoEncoder.isConfigSupported(config);
                    if (support?.supported) {
                        const resolved = support.config || config;
                        return { ...resolved, avc: { format: 'avc' } };
                    }
                } catch {
                    // Try the next encoder setup.
                }
            }
        }
        return null;
    }

    makeLyricVideoFrame(canvas, ctx, timestamp, duration) {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return new VideoFrame(imageData.data, {
            format: 'RGBA',
            codedWidth: canvas.width,
            codedHeight: canvas.height,
            timestamp,
            duration
        });
    }

    canvas2d(canvas, extra = {}) {
        return canvas.getContext('2d', { alpha: false, colorSpace: 'srgb', ...extra })
            || canvas.getContext('2d', { alpha: false, ...extra })
            || canvas.getContext('2d');
    }

    paintInstagramIcon(ctx, x, y, size, color) {
        const inset = size * 0.12;
        const left = x + inset;
        const top = y + inset;
        const box = size - inset * 2;
        const radius = box * 0.22;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = Math.max(1.5, size * 0.08);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(left, top, box, box, radius);
        else ctx.rect(left, top, box, box);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + size * 0.5, y + size * 0.52, size * 0.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + size * 0.7, y + size * 0.3, size * 0.05, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    paintExportBrand(ctx, centerX, centerY, color, scale = 1) {
        const icon = 44 * scale;
        const gap = 20 * scale;
        ctx.save();
        ctx.fillStyle = color;
        ctx.font = `600 ${Math.round(32 * scale)}px Estedad, Tahoma, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.direction = 'ltr';
        const label = 'chords.ir';
        const textW = ctx.measureText(label).width;
        const total = icon + gap + textW;
        const x0 = centerX - total / 2;
        this.paintInstagramIcon(ctx, x0, centerY - icon / 2, icon, color);
        ctx.fillText(label, x0 + icon + gap, centerY);
        ctx.restore();
    }

    withExportBrand(source, isDark) {
        const bar = Math.max(104, Math.round(source.width * 0.12));
        const canvas = document.createElement('canvas');
        canvas.width = source.width;
        canvas.height = source.height + bar;
        const ctx = this.canvas2d(canvas, { willReadFrequently: true });
        const background = isDark ? '#000000' : '#ffffff';
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const sourceCtx = this.canvas2d(source, { willReadFrequently: true });
        ctx.putImageData(sourceCtx.getImageData(0, 0, source.width, source.height), 0, 0);
        this.paintExportBrand(
            ctx,
            canvas.width / 2,
            source.height + bar / 2,
            isDark ? '#ffffff' : '#111111',
            canvas.width / 1080
        );
        return canvas;
    }

    prepareLyricVideoStrips(pack, isDark, destWidth) {
        const spec = this.lyricVideoSpec();
        const width = destWidth || spec.width;
        const background = isDark ? '#000000' : '#ffffff';
        return pack.strips.map((strip) => {
            const height = Math.max(2, Math.round(strip.height * (width / strip.width) / 2) * 2);
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = this.canvas2d(canvas, { willReadFrequently: true });
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, width, height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(strip, 0, 0, width, height);
            return {
                width,
                height,
                pixels: ctx.getImageData(0, 0, width, height)
            };
        });
    }

    copyStripPixels(strips, srcY, height) {
        const width = strips[0]?.width || 1;
        const h = Math.max(0, Math.round(height));
        if (!h || !strips.length) return null;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = h;
        const ctx = this.canvas2d(canvas, { willReadFrequently: true });
        let remaining = h;
        let destY = 0;
        let skip = Math.max(0, Math.round(srcY));
        for (const row of strips) {
            if (remaining <= 0) break;
            if (skip >= row.height) {
                skip -= row.height;
                continue;
            }
            const take = Math.min(row.height - skip, remaining);
            ctx.putImageData(row.pixels, 0, destY - skip, 0, skip, row.width, take);
            destY += take;
            remaining -= take;
            skip = 0;
        }
        return ctx.getImageData(0, 0, width, h);
    }

    createLyricVideoFrame(pack, isDark) {
        const spec = this.lyricVideoSpec();
        const sidePad = Math.round(spec.width * (spec.sidePadRatio || 0) / 2) * 2;
        const minTopPad = Math.round(spec.height * spec.topPadRatio / 2) * 2;
        const bottomPad = minTopPad;
        const contentW = spec.width - sidePad * 2;
        const strips = this.prepareLyricVideoStrips(pack, isDark, contentW);
        const sourceHeight = strips.reduce((sum, row) => sum + row.height, 0);
        const scale = contentW / (pack.width || contentW);
        let headerH = Math.round((pack.headerCss || 0) * scale / 2) * 2;
        headerH = Math.max(0, Math.min(sourceHeight, headerH));
        const headerPixels = headerH ? this.copyStripPixels(strips, 0, headerH) : null;
        const topPad = Math.max(minTopPad, headerH);
        const headerDestY = Math.max(0, topPad - headerH);
        const contentH = spec.height - topPad - bottomPad;
        const bodyHeight = Math.max(0, sourceHeight - headerH);
        const srcViewH = Math.min(bodyHeight, contentH);
        const maxY = Math.max(0, bodyHeight - srcViewH);
        const canvas = document.createElement('canvas');
        canvas.width = spec.width;
        canvas.height = spec.height;
        const ctx = this.canvas2d(canvas, { willReadFrequently: true });
        ctx.imageSmoothingEnabled = false;
        const background = isDark ? '#000000' : '#ffffff';

        const drawAt = (y) => {
            let srcY = Math.max(0, Math.min(maxY, Math.round(y)));
            srcY -= srcY % 2;
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, spec.width, spec.height);
            if (headerPixels) {
                ctx.putImageData(headerPixels, sidePad, headerDestY);
            }
            let remaining = srcViewH;
            let destY = topPad;
            let skip = headerH + srcY;
            for (const row of strips) {
                if (remaining <= 0) break;
                if (skip >= row.height) {
                    skip -= row.height;
                    continue;
                }
                const take = Math.min(row.height - skip, remaining);
                ctx.putImageData(row.pixels, sidePad, destY - skip, 0, skip, row.width, take);
                destY += take;
                remaining -= take;
                skip = 0;
            }
            this.paintExportBrand(
                ctx,
                spec.width / 2,
                spec.height - bottomPad / 2,
                isDark ? '#ffffff' : '#111111',
                1.15
            );
        };

        const yAtTime = (elapsedMs) => {
            const scrollMs = spec.durationMs - spec.holdStartMs - spec.holdEndMs;
            if (scrollMs <= 0 || maxY <= 1 || elapsedMs <= spec.holdStartMs) return 0;
            if (elapsedMs >= spec.holdStartMs + scrollMs) return maxY;
            return ((elapsedMs - spec.holdStartMs) / scrollMs) * maxY;
        };

        return { canvas, ctx, drawAt, yAtTime, spec };
    }

    async exportLyricsVideo() {
        const card = document.getElementById('lyricsDisplay');
        const button = document.getElementById('exportLyricsVideoBtn');
        if (!card) {
            alert('Export is not available.');
            return;
        }

        const encoderConfig = await this.pickAvcEncoderConfig(1080, 1920);
        const mimeType = this.pickVideoMimeType();
        const canRecord = typeof MediaRecorder !== 'undefined'
            && typeof HTMLCanvasElement.prototype.captureStream === 'function'
            && Boolean(mimeType);
        if (!encoderConfig && !canRecord) {
            alert('Video export is not supported in this browser.');
            return;
        }

        const seconds = this.getVideoLengthSeconds();
        const stillSeconds = this.getVideoStillSeconds();
        const endStillSeconds = this.getVideoEndStillSeconds();
        const lengthInput = document.getElementById('videoLength');
        const stillInput = document.getElementById('videoStill');
        const endStillInput = document.getElementById('videoEndStill');
        if (lengthInput) lengthInput.value = seconds;
        if (stillInput) stillInput.value = stillSeconds;
        if (endStillInput) endStillInput.value = endStillSeconds;
        if (this.currentSong) {
            this.currentSong.videoSeconds = seconds;
            this.currentSong.videoStillSeconds = stillSeconds;
            this.currentSong.videoEndStillSeconds = endStillSeconds;
        }

        this.setExportButtonsBusy(true, 'Exporting video…');
        const previousLabel = button.textContent;

        try {
            if (document.fonts?.ready) {
                await document.fonts.ready;
            }
            const isDark = card.classList.contains('theme-dark');
            const source = await this.captureLyricsStrips(card);
            let blob;
            if (encoderConfig) {
                blob = await this.encodeLyricScrollMp4(source, {
                    isDark,
                    encoderConfig,
                    onProgress: (percent) => {
                        button.textContent = `Encoding ${percent}%`;
                    }
                });
            } else {
                button.textContent = 'Recording…';
                blob = await this.recordLyricScrollVideo(source, { isDark, mimeType });
            }
            const extension = blob.type.includes('mp4') ? 'mp4' : 'webm';
            await this.saveExportBlob(blob, this.exportFilename(extension));
        } catch (error) {
            console.error('Video export failed:', error);
            alert('Could not export the lyrics video.');
        } finally {
            button.textContent = previousLabel;
            this.setExportButtonsBusy(false);
        }
    }

    async encodeLyricScrollMp4(source, { isDark, encoderConfig, onProgress }) {
        const { canvas, ctx, drawAt, yAtTime, spec } = this.createLyricVideoFrame(source, isDark);
        const totalFrames = Math.round(spec.durationMs / 1000 * spec.fps);
        const frameDuration = 1e6 / spec.fps;
        const audioConfig = await this.pickAacEncoderConfig();
        const muxerOptions = {
            target: new Mp4Muxer.ArrayBufferTarget(),
            video: {
                codec: 'avc',
                width: spec.width,
                height: spec.height,
                frameRate: spec.fps
            },
            fastStart: 'in-memory',
            firstTimestampBehavior: 'offset'
        };
        if (audioConfig) {
            muxerOptions.audio = {
                codec: 'aac',
                numberOfChannels: audioConfig.numberOfChannels || 2,
                sampleRate: audioConfig.sampleRate || 48000
            };
        }
        const muxer = new Mp4Muxer.Muxer(muxerOptions);

        let encoderError = null;
        let encodedFrames = 0;
        let sawKeyFrame = false;
        const encoder = new VideoEncoder({
            output: (chunk, meta) => {
                if (!sawKeyFrame && chunk.type !== 'key') return;
                sawKeyFrame = true;
                const copied = new Uint8Array(chunk.byteLength);
                chunk.copyTo(copied);
                const data = this.isAnnexBNal(copied) ? this.annexBToLengthPrefixed(copied) : copied;
                muxer.addVideoChunkRaw(
                    data,
                    chunk.type,
                    encodedFrames * frameDuration,
                    frameDuration,
                    meta
                );
                encodedFrames += 1;
            },
            error: (error) => {
                encoderError = error;
            }
        });
        encoder.configure(encoderConfig);

        let audioEncoder = null;
        let encodedAudioChunks = 0;
        if (audioConfig) {
            audioEncoder = new AudioEncoder({
                output: (chunk, meta) => {
                    const data = new Uint8Array(chunk.byteLength);
                    chunk.copyTo(data);
                    const timestamp = encodedAudioChunks * (1024 / (audioConfig.sampleRate || 48000)) * 1e6;
                    const duration = (1024 / (audioConfig.sampleRate || 48000)) * 1e6;
                    muxer.addAudioChunkRaw(data, chunk.type, timestamp, duration, meta);
                    encodedAudioChunks += 1;
                },
                error: (error) => {
                    encoderError = error;
                }
            });
            audioEncoder.configure(audioConfig);
        }

        const waitForQueue = async (which) => {
            while (which.encodeQueueSize > 8) {
                await new Promise((resolve) => {
                    which.ondequeue = () => resolve();
                });
            }
        };

        try {
            for (let i = 0; i < totalFrames; i++) {
                if (encoderError) throw encoderError;
                drawAt(yAtTime((i / spec.fps) * 1000));
                const frame = this.makeLyricVideoFrame(canvas, ctx, i * frameDuration, frameDuration);
                encoder.encode(frame, { keyFrame: true });
                frame.close();
                await waitForQueue(encoder);
                if (i % spec.fps === 0 || i === totalFrames - 1) {
                    onProgress?.(Math.round((i + 1) / totalFrames * 100));
                    await new Promise((resolve) => setTimeout(resolve, 0));
                }
            }
            await encoder.flush();
            if (encoderError) throw encoderError;
            if (encodedFrames === 0) throw new Error('No video frames were encoded.');

            if (audioEncoder) {
                const sampleRate = audioConfig.sampleRate || 48000;
                const channels = audioConfig.numberOfChannels || 2;
                const framesPerChunk = 1024;
                const totalSamples = Math.ceil((spec.durationMs / 1000 * sampleRate) / framesPerChunk) * framesPerChunk;
                for (let start = 0; start < totalSamples; start += framesPerChunk) {
                    if (encoderError) throw encoderError;
                    const audioData = new AudioData({
                        format: 'f32',
                        sampleRate,
                        numberOfFrames: framesPerChunk,
                        numberOfChannels: channels,
                        timestamp: (start / sampleRate) * 1e6,
                        data: new Float32Array(framesPerChunk * channels)
                    });
                    audioEncoder.encode(audioData);
                    audioData.close();
                    await waitForQueue(audioEncoder);
                }
                await audioEncoder.flush();
                if (encoderError) throw encoderError;
            }

            muxer.finalize();
            const buffer = muxer.target.buffer;
            if (this.readMp4DurationSeconds(buffer) < 1) {
                throw new Error('The exported video is missing a duration.');
            }
            return new Blob([buffer], { type: 'video/mp4' });
        } finally {
            try { encoder.close(); } catch { /* already closed */ }
            try { audioEncoder?.close(); } catch { /* already closed */ }
        }
    }

    async recordLyricScrollVideo(source, { isDark, mimeType }) {
        const { canvas, drawAt, yAtTime, spec } = this.createLyricVideoFrame(source, isDark);
        canvas.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
        document.body.appendChild(canvas);

        const stream = canvas.captureStream(0);
        const track = stream.getVideoTracks()[0];
        drawAt(0);
        track.requestFrame?.();

        const recorder = new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: 12_000_000
        });
        const chunks = [];
        recorder.ondataavailable = (event) => {
            if (event.data && event.data.size) chunks.push(event.data);
        };

        const stopped = new Promise((resolve, reject) => {
            recorder.onerror = () => reject(new Error('Could not record the video.'));
            recorder.onstop = () => resolve();
        });

        recorder.start(200);

        const startedAt = performance.now();
        await new Promise((resolve) => {
            const tick = (now) => {
                const elapsed = now - startedAt;
                drawAt(yAtTime(elapsed));
                track.requestFrame?.();
                if (elapsed < spec.durationMs) {
                    requestAnimationFrame(tick);
                } else {
                    drawAt(yAtTime(spec.durationMs));
                    track.requestFrame?.();
                    resolve();
                }
            };
            requestAnimationFrame(tick);
        });

        await new Promise((resolve) => setTimeout(resolve, 180));
        if (recorder.state !== 'inactive') recorder.stop();
        await stopped;
        stream.getTracks().forEach((track) => track.stop());
        canvas.remove();

        const type = recorder.mimeType || mimeType || 'video/webm';
        return new Blob(chunks, { type });
    }

    async waitAnimationFrames(count = 2) {
        for (let i = 0; i < count; i += 1) {
            await new Promise((resolve) => requestAnimationFrame(resolve));
        }
    }

    cssBox(el, origin) {
        const rect = el.getBoundingClientRect();
        return {
            x: rect.left - origin.left,
            y: rect.top - origin.top,
            w: rect.width,
            h: rect.height
        };
    }

    fillRoundRect(ctx, x, y, w, h, radius) {
        const r = Math.max(0, Math.min(radius, w / 2, h / 2));
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
        else ctx.rect(x, y, w, h);
        ctx.fill();
    }

    paintBox(ctx, el, origin) {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return;
        const box = this.cssBox(el, origin);
        if (box.w < 0.5 || box.h < 0.5) return;
        const fill = style.backgroundColor;
        if (fill && fill !== 'rgba(0, 0, 0, 0)' && fill !== 'transparent') {
            ctx.fillStyle = fill;
            const radius = parseFloat(style.borderTopLeftRadius) || 0;
            this.fillRoundRect(ctx, box.x, box.y, box.w, box.h, radius);
        }
    }

    clusterLyricChars(chars) {
        const groups = [];
        let current = [];
        chars.forEach((entry) => {
            if (!current.length) {
                current.push(entry);
                return;
            }
            const prev = current[current.length - 1];
            const gap = Math.min(
                Math.abs(entry.rect.left - prev.rect.right),
                Math.abs(prev.rect.left - entry.rect.right)
            );
            if (gap > 3) {
                groups.push(current);
                current = [entry];
            } else {
                current.push(entry);
            }
        });
        if (current.length) groups.push(current);
        return groups;
    }

    paintTextNode(ctx, node, origin) {
        const text = node.textContent;
        if (!text) return;
        const parent = node.parentElement;
        if (!parent) return;
        const style = getComputedStyle(parent);
        if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return;

        const range = document.createRange();
        const lines = [];
        for (let i = 0; i < text.length; i += 1) {
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const rect = range.getBoundingClientRect();
            if (rect.width < 0.15 && rect.height < 0.15) continue;
            let line = lines.find((entry) => Math.abs(entry.top - rect.top) <= 3);
            if (!line) {
                line = { top: rect.top, chars: [] };
                lines.push(line);
            }
            line.chars.push({ ch: text[i], rect });
        }
        if (!lines.length) return;

        ctx.save();
        ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        ctx.fillStyle = style.color;
        ctx.textBaseline = 'alphabetic';
        ctx.direction = 'ltr';
        ctx.textAlign = 'left';
        const ascent = ctx.measureText('مA').fontBoundingBoxAscent
            || parseFloat(style.fontSize) * 0.8;

        lines.forEach((line) => {
            const y = line.top - origin.top + ascent;
            this.clusterLyricChars(line.chars).forEach((cluster) => {
                const str = cluster.map((entry) => entry.ch).join('');
                if (!str.trim()) return;
                const left = Math.min(...cluster.map((entry) => entry.rect.left));
                const right = Math.max(...cluster.map((entry) => entry.rect.right));
                ctx.letterSpacing = '0px';
                if (str.length > 1) {
                    const natural = ctx.measureText(str).width;
                    ctx.letterSpacing = `${(right - left - natural) / (str.length - 1)}px`;
                }
                ctx.fillText(str, left - origin.left, y);
            });
        });
        ctx.restore();
    }

    paintTextTree(ctx, root, origin, clip) {
        if (!root) return;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) => {
                if (!node.textContent) return NodeFilter.FILTER_REJECT;
                const el = node.parentElement;
                if (!el) return NodeFilter.FILTER_REJECT;
                if (el.closest('.sel-handle, .melody-break-source, .dash-break-nl, .lyric-section-overlay, .lyric-split-overlay')) {
                    return NodeFilter.FILTER_REJECT;
                }
                const style = getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden') {
                    return NodeFilter.FILTER_REJECT;
                }
                if (!this.boxIntersectsClip(this.cssBox(el, origin), clip)) {
                    return NodeFilter.FILTER_REJECT;
                }
                return NodeFilter.FILTER_ACCEPT;
            }
        });
        let node;
        while ((node = walker.nextNode())) this.paintTextNode(ctx, node, origin);
    }

    boxIntersectsClip(box, clip) {
        if (!clip) return true;
        const pad = 48;
        return box.y + box.h >= clip.y - pad && box.y <= clip.y + clip.h + pad;
    }

    paintLyricsCard(ctx, card, origin, clip) {
        card.querySelectorAll('.export-meta-chip, .lyric-section-fill').forEach((el) => {
            if (!this.boxIntersectsClip(this.cssBox(el, origin), clip)) return;
            this.paintBox(ctx, el, origin);
        });
        card.querySelectorAll('.melody-break-line').forEach((el) => {
            const style = getComputedStyle(el);
            if (style.display === 'none') return;
            const box = this.cssBox(el, origin);
            if (!this.boxIntersectsClip(box, clip)) return;
            ctx.fillStyle = style.backgroundColor === 'rgba(0, 0, 0, 0)' ? style.color : style.backgroundColor;
            ctx.fillRect(box.x, box.y, box.w, Math.max(1, box.h));
        });
        this.paintTextTree(ctx, card.querySelector('.lyrics-meta'), origin, clip);
        this.paintTextTree(ctx, card.querySelector('.lyrics-content'), origin, clip);
        card.querySelectorAll('.chord-label').forEach((el) => {
            const box = this.cssBox(el, origin);
            if (!this.boxIntersectsClip(box, clip)) return;
            const onText = el.classList.contains('on-text');
            if (!onText) this.paintBox(ctx, el, origin);
            const style = getComputedStyle(el);
            ctx.save();
            ctx.font = style.font;
            ctx.fillStyle = style.color;
            ctx.direction = 'ltr';
            ctx.textBaseline = 'middle';
            if (onText) {
                const rtl = card.classList.contains('rtl') || card.classList.contains('align-right');
                const pad = parseFloat(style.paddingInlineStart) || parseFloat(style.paddingLeft) || 5;
                ctx.textAlign = rtl ? 'right' : 'left';
                ctx.fillText(el.textContent || '', rtl ? box.x + box.w - pad : box.x + pad, box.y + box.h / 2);
            } else {
                ctx.textAlign = 'left';
                const pad = parseFloat(style.paddingInlineStart) || parseFloat(style.paddingLeft) || 5;
                ctx.fillText(el.textContent || '', box.x + pad, box.y + box.h / 2);
            }
            ctx.restore();
        });
        card.querySelectorAll('.lyric-downbeat').forEach((el) => {
            const style = getComputedStyle(el);
            if (style.display === 'none') return;
            const box = this.cssBox(el, origin);
            if (!this.boxIntersectsClip(box, clip)) return;
            ctx.save();
            ctx.font = style.font;
            ctx.fillStyle = style.color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(el.textContent || "'", box.x + box.w / 2, box.y + box.h);
            ctx.restore();
        });
    }

    async captureLyricsStrips(card) {
        const width = card.offsetWidth || 540;
        const isDark = card.classList.contains('theme-dark');
        const background = isDark ? '#000000' : '#ffffff';
        const hiddenHandles = [];
        card.querySelectorAll('.sel-handle').forEach((handle) => {
            if (!handle.hidden) {
                handle.hidden = true;
                hiddenHandles.push(handle);
            }
        });
        const previousOverflow = card.style.overflow;
        const previousHeight = card.style.height;
        const previousScroll = card.scrollTop;
        const fullHeight = Math.max(card.scrollHeight, card.offsetHeight);
        const pixelRatio = Math.min(2, Math.max(2, 1080 / width));
        card.classList.add('is-export');
        card.style.overflow = 'hidden';
        card.style.height = `${fullHeight}px`;
        card.scrollTop = 0;
        this.positionLyricOverlays();
        await this.waitAnimationFrames(2);
        this.positionLyricOverlays();

        try {
            const origin = card.getBoundingClientRect();
            const contentEl = card.querySelector('.lyrics-content');
            const headerCss = contentEl
                ? Math.max(0, contentEl.getBoundingClientRect().top - origin.top)
                : 0;
            const stripCss = 256;
            const strips = [];
            for (let y = 0; y < fullHeight; y += stripCss) {
                const h = Math.min(stripCss, fullHeight - y);
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(width * pixelRatio);
                canvas.height = Math.round(h * pixelRatio);
                const ctx = this.canvas2d(canvas, { willReadFrequently: true });
                ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, -y * pixelRatio);
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.fillStyle = background;
                ctx.fillRect(0, y, width, h);
                this.paintLyricsCard(ctx, card, origin, { y, h });
                strips.push(canvas);
            }
            return { strips, width, height: fullHeight, pixelRatio, isDark, background, headerCss };
        } finally {
            card.classList.remove('is-export');
            card.style.overflow = previousOverflow;
            card.style.height = previousHeight;
            card.scrollTop = previousScroll;
            hiddenHandles.forEach((handle) => {
                handle.hidden = false;
            });
            this.positionLyricOverlays();
        }
    }

    stitchLyricStrips(pack) {
        const width = pack.strips[0]?.width || 1;
        const height = pack.strips.reduce((sum, strip) => sum + strip.height, 0) || 1;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = this.canvas2d(canvas, { willReadFrequently: true });
        ctx.fillStyle = pack.background || '#ffffff';
        ctx.fillRect(0, 0, width, height);
        let y = 0;
        pack.strips.forEach((strip) => {
            const stripCtx = this.canvas2d(strip, { willReadFrequently: true });
            ctx.putImageData(stripCtx.getImageData(0, 0, strip.width, strip.height), 0, y);
            y += strip.height;
        });
        return canvas;
    }

    async captureLyricsCanvas(card) {
        const pack = await this.captureLyricsStrips(card);
        return this.withExportBrand(this.stitchLyricStrips(pack), pack.isDark);
    }

    updateChordLegend() {
        const usedChords = new Set((this.currentSong.annotations || []).map(a => a.chord));
        const container = document.getElementById('chordLegendList');
        const deleteBtn = document.getElementById('deleteAllChordsBtn');
        if (deleteBtn) deleteBtn.disabled = this.playMode || usedChords.size === 0;

        if (usedChords.size === 0) {
            container.innerHTML = '<p style="color: var(--text-light); font-size: 0.875rem;">No chords added yet</p>';
            return;
        }

        container.innerHTML = '';

        Array.from(usedChords).sort().forEach(chord => {
            const item = document.createElement('div');
            item.className = 'legend-item';
            item.style.backgroundColor = this.getChordFill(chord);
            const colorBox = document.createElement('div');
            colorBox.className = 'legend-color';
            colorBox.style.backgroundColor = this.getChordFill(chord);

            const label = document.createElement('span');
            label.textContent = this.displayChord(chord);

            item.appendChild(colorBox);
            item.appendChild(label);
            container.appendChild(item);
        });
    }

    chordColorKey(chord) {
        return this.displayChord(chord || '').trim().toLowerCase();
    }

    bindChordColorPicker() {
        const button = document.getElementById('chordColorBtn');
        const palette = document.getElementById('chordColorPalette');
        if (!button || !palette) return;
        palette.replaceChildren();
        this.colorPalette.forEach((color) => {
            const swatch = document.createElement('button');
            swatch.type = 'button';
            swatch.className = 'chord-color-swatch';
            swatch.style.backgroundColor = color;
            swatch.dataset.color = color;
            swatch.setAttribute('aria-label', `Use color ${color}`);
            swatch.addEventListener('click', () => this.pickSongChordColor(color));
            palette.appendChild(swatch);
        });
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            const open = palette.hidden;
            this.setChordColorPaletteOpen(open);
        });
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.chord-color-wrap')) this.setChordColorPaletteOpen(false);
        });
    }

    setChordColorPaletteOpen(open) {
        const button = document.getElementById('chordColorBtn');
        const palette = document.getElementById('chordColorPalette');
        if (!button || !palette) return;
        palette.hidden = !open;
        button.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) this.syncChordColorSwatches();
    }

    updateChordColorButton() {
        const button = document.getElementById('chordColorBtn');
        if (!button) return;
        const chord = this.displayChord(document.getElementById('chordInput')?.value || '').trim();
        button.hidden = !chord;
        if (chord) {
            button.style.backgroundColor = this.pendingEdit?.color || this.getChordColor(chord);
        }
        this.syncChordColorSwatches();
    }

    syncChordColorSwatches() {
        const palette = document.getElementById('chordColorPalette');
        if (!palette || palette.hidden) return;
        const chord = this.displayChord(document.getElementById('chordInput')?.value || '').trim();
        const current = chord
            ? (this.pendingEdit?.color || this.getChordColor(chord)).toLowerCase()
            : '';
        palette.querySelectorAll('.chord-color-swatch').forEach((swatch) => {
            swatch.classList.toggle('selected', (swatch.dataset.color || '').toLowerCase() === current);
        });
    }

    pickSongChordColor(color) {
        if (!this.pendingEdit || !color) return;
        this.pendingEdit.color = color;
        this.setChordColorPaletteOpen(false);
        this.updateChordColorButton();
        this.renderAnnotationView();
    }

    getChordColor(chord) {
        const map = this.getSongColorMap();
        if (map[chord]) return map[chord];
        const key = this.chordColorKey(chord);
        const match = Object.keys(map).find((name) => this.chordColorKey(name) === key);
        if (match) return map[match];
        return this.pickDistinctColor(Object.values(map));
    }

    getChordFill(chord) {
        const theme = this.getLyricTheme();
        return this.withAlpha(this.getChordColor(chord), this.highlightAlpha[theme]);
    }

    getPendingFill() {
        return 'rgba(79, 70, 229, 0.18)';
    }

    playListedChord(chord, target) {
        this.flashSoundingTarget(target);
        this.playPianoChord(chord);
    }

    countUniqueChords(song) {
        const seen = new Set();
        const add = (chord) => {
            const name = this.displayChord(chord || '').trim().toLowerCase();
            if (name) seen.add(name);
        };
        (song?.annotations || []).forEach((annotation) => add(annotation.chord));
        (song?.sheet?.lines || []).forEach((line) => {
            if (line.kind !== 'chords') return;
            (line.placements || []).forEach((chord) => add(chord.name));
        });
        return seen.size;
    }

    getSongChordList(song = this.currentSong) {
        const seen = [];
        const annotations = [...(song?.annotations || [])].sort((a, b) => a.start - b.start);
        annotations.forEach((annotation) => {
            if (annotation.chord && !seen.includes(annotation.chord)) {
                seen.push(annotation.chord);
            }
        });
        (song?.sheet?.lines || []).forEach((line) => {
            if (line.kind !== 'chords') return;
            (line.placements || []).forEach((chord) => {
                if (chord.name && !seen.includes(chord.name)) seen.push(chord.name);
            });
        });
        if (this.pendingEdit?.chord && !seen.includes(this.pendingEdit.chord)) {
            seen.push(this.pendingEdit.chord);
        }
        return seen;
    }

    getSongColorMap(song = this.currentSong) {
        const map = {};
        const custom = song?.chordColors || {};
        const pendingKey = this.pendingEdit?.color
            ? this.chordColorKey(this.pendingEdit.chord || document.getElementById('chordInput')?.value || '')
            : '';
        const byKey = {};
        let autoIndex = 0;
        this.getSongChordList(song).forEach((chord) => {
            const key = this.chordColorKey(chord);
            if (!byKey[key]) {
                if (this.pendingEdit?.color && key && key === pendingKey) {
                    byKey[key] = this.pendingEdit.color;
                } else {
                    byKey[key] = custom[key] || this.colorPalette[autoIndex % this.colorPalette.length];
                    if (!custom[key]) autoIndex += 1;
                }
            }
            map[chord] = byKey[key];
        });
        return map;
    }

    pickDistinctColor(used) {
        const taken = used || [];
        return this.colorPalette.find((color) => !taken.includes(color)) || this.colorPalette[taken.length % this.colorPalette.length];
    }

    remapChordColors() {
        // Colors are assigned per song at render time so nearby chords stay distinct.
    }

    mixWithSurface(color, amount) {
        const value = String(color || '').trim();
        let r = 0;
        let g = 0;
        let b = 0;
        const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (hex) {
            let raw = hex[1];
            if (raw.length === 3) raw = raw.split('').map((ch) => ch + ch).join('');
            const n = parseInt(raw, 16);
            r = (n >> 16) & 255;
            g = (n >> 8) & 255;
            b = n & 255;
        } else {
            const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
            if (!rgb) return color;
            r = Number(rgb[1]);
            g = Number(rgb[2]);
            b = Number(rgb[3]);
        }
        const bg = this.getLyricTheme() === 'dark' ? 0 : 255;
        const mix = (channel) => Math.round(channel * amount + bg * (1 - amount));
        return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
    }

    withAlpha(color, alpha) {
        const value = String(color || '').trim();
        const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (hex) {
            let raw = hex[1];
            if (raw.length === 3) {
                raw = raw.split('').map((ch) => ch + ch).join('');
            }
            const n = parseInt(raw, 16);
            const r = (n >> 16) & 255;
            const g = (n >> 8) & 255;
            const b = n & 255;
            return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
        const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (rgb) {
            return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
        }
        return value;
    }

    finishAnnotation() {
        this.closeChordModal();

        if (this.editingIndex >= 0) {
            this.songs[this.editingIndex] = this.currentSong;
        } else {
            this.songs.push(this.currentSong);
            this.editingIndex = this.songs.length - 1;
        }

        this.saveData();
        this.showView('songList');
    }

    songArtists() {
        const names = [];
        const seen = new Set();
        this.songs.forEach((song) => {
            const name = (song.artist || '').trim();
            if (!name || seen.has(name)) return;
            seen.add(name);
            names.push(name);
        });
        names.sort((a, b) => a.localeCompare(b, 'fa'));
        return names;
    }

    renderArtistFilter() {
        const bar = document.getElementById('songFilter');
        const select = document.getElementById('artistFilter');
        const clear = document.getElementById('clearArtistFilter');
        if (!select || !bar) return;
        const artists = this.songArtists();
        if (this.artistFilter && !artists.includes(this.artistFilter)) this.artistFilter = '';
        select.replaceChildren();
        const all = document.createElement('option');
        all.value = '';
        all.textContent = 'All singers';
        select.appendChild(all);
        artists.forEach((name) => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            select.appendChild(option);
        });
        select.value = this.artistFilter || '';
        select.disabled = artists.length === 0;
        if (clear) clear.disabled = !this.artistFilter;
        bar.hidden = this.songs.length === 0;
    }

    songActionIcon(kind) {
        const paths = {
            favorite: '<path d="M12 3.2l2.35 4.76 5.25.76-3.8 3.7.9 5.23L12 15.2l-4.7 2.45.9-5.23-3.8-3.7 5.25-.76L12 3.2z"/>',
            view: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
            edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>',
            delete: '<path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M7 7l1 13h8l1-13"/>'
        };
        return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths[kind] || ''}</svg>`;
    }

    songActionButton(kind, label, onClick) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `song-icon-btn song-icon-${kind}`;
        button.setAttribute('aria-label', label);
        button.title = label;
        button.innerHTML = this.songActionIcon(kind);
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            onClick();
        });
        return button;
    }

    renderSongList() {
        const container = document.getElementById('songList');
        this.renderArtistFilter();

        const emptyMessage = (text) => {
            container.replaceChildren();
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            const note = document.createElement('p');
            note.textContent = text;
            empty.appendChild(note);
            container.appendChild(empty);
        };

        if (this.songs.length === 0) {
            emptyMessage('No songs yet. Create your first song!');
            if (this.liveMode) this.syncLiveSongsFromList();
            return;
        }

        const filter = this.artistFilter;
        container.replaceChildren();
        let shown = 0;

        this.songs.forEach((song, index) => {
            const artistName = (song.artist || '').trim();
            if (filter && artistName !== filter) return;
            shown += 1;

            const card = document.createElement('div');
            card.className = 'song-card';

            const main = document.createElement('div');
            main.className = 'song-card-main';

            const title = document.createElement('h3');
            title.dir = 'auto';
            title.textContent = song.title || 'Untitled';

            main.appendChild(title);
            if (artistName) {
                const artist = document.createElement('span');
                artist.className = 'song-card-artist';
                artist.dir = 'auto';
                artist.textContent = artistName;
                main.appendChild(artist);
            }

            const actions = document.createElement('div');
            actions.className = 'song-card-actions';
            const favorite = this.songActionButton(
                'favorite',
                song.favorite ? 'Remove favourite' : 'Favourite',
                () => this.toggleFavorite(index)
            );
            favorite.setAttribute('aria-pressed', song.favorite ? 'true' : 'false');
            actions.appendChild(favorite);
            actions.appendChild(this.songActionButton('view', 'View', () => this.viewSong(index)));
            actions.appendChild(this.songActionButton('edit', 'Edit', () => this.editSong(index)));
            actions.appendChild(this.songActionButton('delete', 'Delete', () => this.deleteSong(index)));

            card.appendChild(main);
            card.appendChild(actions);
            container.appendChild(card);
        });

        if (!shown) emptyMessage('No songs for this singer.');
        if (this.liveMode) this.syncLiveSongsFromList();
    }

    collectChordsByKey() {
        const groups = [];
        const indexByKey = new Map();

        this.songs.forEach((song) => {
            const key = MusicTheory.normalizePreferredScale(song.scale) || 'No key';
            const chords = this.getSongChordList(song).filter(Boolean);
            if (!chords.length) return;

            if (!indexByKey.has(key)) {
                indexByKey.set(key, groups.length);
                groups.push({ key, chords: [] });
            }
            const group = groups[indexByKey.get(key)];
            chords.forEach((chord) => {
                if (!group.chords.includes(chord)) group.chords.push(chord);
            });
        });

        return groups;
    }

    renderAllChords() {
        const container = document.getElementById('allChordsList');
        const groups = this.collectChordsByKey();
        container.replaceChildren();

        if (!groups.length) {
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            empty.innerHTML = '<p>No chords in your songs yet.</p>';
            container.appendChild(empty);
            return;
        }

        groups.forEach((group) => {
            const row = document.createElement('div');
            row.className = 'all-chords-row';

            const keyLabel = document.createElement('span');
            keyLabel.className = 'all-chords-key';
            keyLabel.dir = 'ltr';
            keyLabel.textContent = `${group.key}:`;
            row.appendChild(keyLabel);

            const chords = document.createElement('div');
            chords.className = 'all-chords-values';
            group.chords.forEach((chord, index) => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'training-chord';
                chip.dir = 'ltr';
                chip.textContent = this.displayChord(chord);
                chip.setAttribute('aria-label', `Play ${this.displayChord(chord)}`);
                chip.style.backgroundColor = this.withAlpha(
                    this.colorPalette[index % this.colorPalette.length],
                    this.highlightAlpha.light
                );
                chip.addEventListener('pointerdown', (e) => {
                    if (e.pointerType === 'mouse' || e.button) return;
                    this.playListedChord(chord, chip);
                });
                chip.addEventListener('click', () => this.playListedChord(chord, chip));
                chords.appendChild(chip);
            });

            row.appendChild(chords);
            container.appendChild(row);
        });
    }

    toggleFavorite(index) {
        const song = this.songs[index];
        if (!song) return;
        song.favorite = !song.favorite;
        this.saveData();
        this.renderSongList();
    }

    viewSong(index) {
        this.editingIndex = index;
        this.currentSong = JSON.parse(JSON.stringify(this.songs[index]));
        if (this.songs[index]?.sheet?.lines?.length) {
            this.showView('live');
            return;
        }
        this.showView('annotation');
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    getDataPayload() {
        return {
            updatedAt: this.localUpdatedAt || new Date().toISOString(),
            songs: this.songs,
            chordColors: this.chordColors,
            nextColorIndex: this.nextColorIndex
        };
    }

    applyData(data) {
        this.songs = data.songs || [];
        this.chordColors = data.chordColors || {};
        this.nextColorIndex = data.nextColorIndex || 0;
        this.localUpdatedAt = data.updatedAt || this.localUpdatedAt;
        this.remapChordColors();
    }

    loadLocalCache() {
        try {
            const data = localStorage.getItem('chordAnnotatorData');
            if (data) {
                const parsed = JSON.parse(data);
                this.applyData(parsed);
            }
            const token = localStorage.getItem('chordAnnotatorGithubToken');
            if (token) {
                document.getElementById('githubTokenInput').value = token;
            }
        } catch (e) {
            console.error('Error loading data:', e);
        }
        this.loadSyncMemory();
    }

    saveLocalCache() {
        try {
            localStorage.setItem('chordAnnotatorData', JSON.stringify(this.getDataPayload()));
        } catch (e) {
            console.error('Error saving data:', e);
            alert('Error saving data. Your device storage might be full.');
        }
    }

    saveData() {
        this.localUpdatedAt = new Date().toISOString();
        this.noteLocalSongKeys();
        this.saveLocalCache();
        this.scheduleGithubPush();
    }

    getGithubToken() {
        return (localStorage.getItem('chordAnnotatorGithubToken') || '').trim();
    }

    toggleSyncPanel() {
        document.getElementById('syncPanel').classList.toggle('open');
    }

    saveGithubToken() {
        const token = document.getElementById('githubTokenInput').value.trim();
        if (!token) {
            localStorage.removeItem('chordAnnotatorGithubToken');
            this.syncState = 'needs-token';
            this.updateSyncBanner();
            return;
        }
        localStorage.setItem('chordAnnotatorGithubToken', token);
        this.syncState = 'saving';
        this.updateSyncBanner();
        this.verifyAndPushToken().catch((error) => {
            this.syncState = 'error';
            this.updateSyncBanner(error.message || 'Token could not save to GitHub.');
        });
    }

    async verifyAndPushToken() {
        await this.verifyGithubToken();
        await this.pushToGithub();
        await this.refreshFromGithub();
    }

    async verifyGithubToken() {
        const token = this.getGithubToken();
        if (!token) {
            throw new Error('Paste the long GitHub access code first.');
        }
        if (!/^(ghp_|github_pat_)/.test(token)) {
            throw new Error('That does not look like a GitHub access code. It should start with ghp_ or github_pat_.');
        }

        const response = await fetch(`https://api.github.com/repos/${this.github.owner}/${this.github.repo}`, {
            headers: this.githubHeaders()
        }).catch((error) => {
            throw new Error(this.friendlyNetworkError(error));
        });
        if (!response.ok) {
            throw new Error(await this.readGithubError(response));
        }
    }

    async readGithubError(response) {
        let githubMessage = '';
        try {
            const body = await response.json();
            githubMessage = body.message || '';
        } catch (e) {
            githubMessage = '';
        }

        if (response.status === 401) {
            return 'GitHub says this token is invalid. Paste the long code shown once (ghp_ or github_pat_), not the token name.';
        }
        if (response.status === 403) {
            return 'GitHub blocked write access. Create a classic token with public_repo checked, then paste the long code.';
        }
        if (response.status === 404) {
            return 'This token cannot see the Chord repo. Create a new token with public_repo checked.';
        }
        return githubMessage || `GitHub save failed (${response.status}).`;
    }

    githubHeaders(includeAuth = true) {
        const headers = {
            Accept: 'application/vnd.github+json'
        };
        const token = this.getGithubToken();
        if (includeAuth && token) {
            headers.Authorization = `Bearer ${token}`;
        }
        return headers;
    }

    githubGetHeaders() {
        const headers = this.githubHeaders();
        headers['If-None-Match'] = `"nocache-${Date.now()}-${Math.random().toString(16).slice(2)}"`;
        return headers;
    }

    githubContentsUrl() {
        const { owner, repo, path, branch } = this.github;
        return `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`;
    }

    githubWriteUrl() {
        const { owner, repo, path } = this.github;
        return `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
    }

    encodeBase64(text) {
        const bytes = new TextEncoder().encode(text);
        let binary = '';
        bytes.forEach((byte) => {
            binary += String.fromCharCode(byte);
        });
        return btoa(binary);
    }

    decodeBase64(content) {
        const clean = String(content || '').replace(/\n/g, '');
        const binary = atob(clean);
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        return new TextDecoder().decode(bytes);
    }

    loadSyncMemory() {
        let stored = null;
        try {
            stored = JSON.parse(localStorage.getItem('chordAnnotatorSyncMemory') || 'null');
        } catch (e) {
            stored = null;
        }
        if (stored && Array.isArray(stored.knownKeys) && stored.baselines && typeof stored.baselines === 'object') {
            this.knownSongKeys = new Set(stored.knownKeys);
            this.songBaselines = stored.baselines;
            return;
        }
        this.knownSongKeys = new Set();
        this.songBaselines = {};
        this.songs.forEach((song) => {
            const key = SongSync.songKey(song);
            if (!key) return;
            this.knownSongKeys.add(key);
            this.songBaselines[key] = SongSync.songSignature(song);
        });
        this.persistSyncMemory();
    }

    persistSyncMemory() {
        try {
            localStorage.setItem('chordAnnotatorSyncMemory', JSON.stringify({
                knownKeys: Array.from(this.knownSongKeys),
                baselines: this.songBaselines
            }));
        } catch (e) {
            console.error('Error saving sync memory:', e);
        }
    }

    noteLocalSongKeys() {
        this.songs.forEach((song) => {
            const key = SongSync.songKey(song);
            if (key) this.knownSongKeys.add(key);
        });
        this.persistSyncMemory();
    }

    rememberMergedSongs(songs, baselineUpdates) {
        if (baselineUpdates) Object.assign(this.songBaselines, baselineUpdates);
        (songs || []).forEach((song) => {
            const key = SongSync.songKey(song);
            if (key) this.knownSongKeys.add(key);
        });
        this.persistSyncMemory();
    }

    markLibrarySynced(songs) {
        (songs || []).forEach((song) => {
            const key = SongSync.songKey(song);
            if (!key) return;
            this.knownSongKeys.add(key);
            this.songBaselines[key] = SongSync.songSignature(song);
        });
        this.persistSyncMemory();
    }

    adoptMergedLibrary(songs, chordColors, nextColorIndex, baselineUpdates) {
        this.songs = songs;
        this.chordColors = chordColors;
        this.nextColorIndex = nextColorIndex;
        this.rememberMergedSongs(songs, baselineUpdates);
        this.saveLocalCache();
        if (this.currentView === 'songList') this.renderSongList();
        if (this.currentView === 'live') this.populateLiveSongSelect();
    }

    async fetchGithubData(requireAuth = false) {
        try {
            const response = await fetch(this.githubContentsUrl(), {
                headers: this.githubGetHeaders()
            });
            if (response.status === 404) {
                if (requireAuth) return { data: null, sha: null };
                return this.fetchStaticSongsFile();
            }
            if (!response.ok) {
                if (!requireAuth) return this.fetchStaticSongsFile();
                throw new Error(await this.readGithubError(response));
            }
            const payload = await response.json();
            const text = await this.githubFileText(payload, this.github.branch);
            const parsed = JSON.parse(text);
            return { data: parsed, sha: payload.sha };
        } catch (error) {
            if (requireAuth) {
                throw new Error(this.friendlyNetworkError(error));
            }
            return this.fetchStaticSongsFile();
        }
    }

    async githubFileText(payload, ref) {
        if (payload && payload.content && payload.encoding !== 'none') {
            return this.decodeBase64(payload.content);
        }
        const { owner, repo, path } = this.github;
        const headers = this.githubGetHeaders();
        headers.Accept = 'application/vnd.github.raw+json';
        const response = await fetch(
            `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`,
            { headers }
        );
        if (!response.ok) {
            throw new Error(await this.readGithubError(response));
        }
        return response.text();
    }

    async fetchStaticSongsFile() {
        const response = await fetch('songs-data.json', { cache: 'no-store' });
        if (!response.ok) {
            throw new Error('Could not load songs from GitHub');
        }
        return { data: await response.json(), sha: this.githubSha };
    }

    async refreshFromGithub() {
        this.syncState = 'loading';
        this.updateSyncBanner();
        try {
            const { data, sha } = await this.fetchGithubData();
            this.githubSha = sha;
            const remoteSongs = data && Array.isArray(data.songs) ? data.songs : [];
            const merged = SongSync.mergeSongLists(
                remoteSongs,
                this.songs,
                this.knownSongKeys,
                this.songBaselines
            );
            const chordColors = SongSync.mergeChordColors(data && data.chordColors, this.chordColors);
            const nextColorIndex = Math.max(
                Number(data && data.nextColorIndex) || 0,
                Number(this.nextColorIndex) || 0
            );
            this.adoptMergedLibrary(merged.songs, chordColors, nextColorIndex, merged.baselineUpdates);
            const remoteSig = SongSync.librarySignature(
                remoteSongs,
                data && data.chordColors,
                data && data.nextColorIndex
            );
            const mergedSig = SongSync.librarySignature(merged.songs, chordColors, nextColorIndex);
            if (mergedSig === remoteSig) {
                this.markLibrarySynced(merged.songs);
                this.syncState = this.getGithubToken() ? 'ok' : 'needs-token';
                this.updateSyncBanner();
            } else if (this.getGithubToken()) {
                this.scheduleGithubPush();
            } else {
                this.syncState = 'needs-token';
                this.updateSyncBanner();
            }
        } catch (error) {
            console.error('GitHub sync error:', error);
            this.syncState = this.songs.length ? 'offline' : 'error';
            this.updateSyncBanner(this.friendlyNetworkError(error));
            this.renderSongList();
        }
    }

    friendlyNetworkError(error) {
        const message = error && error.message ? String(error.message) : '';
        if (/failed to fetch|networkerror|load failed/i.test(message)) {
            return 'Could not reach GitHub. Showing songs saved on this phone.';
        }
        return message || 'Could not reach GitHub.';
    }

    scheduleGithubPush() {
        if (!this.getGithubToken()) {
            this.syncState = 'needs-token';
            this.updateSyncBanner();
            return;
        }
        clearTimeout(this.githubPushTimer);
        this.syncState = 'saving';
        this.updateSyncBanner();
        this.githubPushTimer = setTimeout(() => {
            this.pushToGithub().catch((error) => {
                console.error(error);
                this.syncState = 'error';
                this.updateSyncBanner(error.message || 'Could not save to GitHub.');
            });
        }, 1500);
    }

    async fetchRemoteLibrary() {
        const { owner, repo, path, branch } = this.github;
        const headers = this.githubGetHeaders();
        const empty = { songs: [], chordColors: {}, nextColorIndex: 0 };
        const refRes = await fetch(
            `https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`,
            { headers }
        );
        if (refRes.status === 404) return { sha: null, data: empty };
        if (!refRes.ok) {
            throw new Error(await this.readGithubError(refRes));
        }
        const ref = await refRes.json();
        const commitSha = ref.object && ref.object.sha;
        if (!commitSha) return { sha: null, data: empty };

        const fileRes = await fetch(
            `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(commitSha)}`,
            { headers: this.githubGetHeaders() }
        );
        if (fileRes.status === 404) return { sha: null, data: empty };
        if (!fileRes.ok) {
            throw new Error(await this.readGithubError(fileRes));
        }
        const file = await fileRes.json();
        const text = await this.githubFileText(file, commitSha);
        const data = JSON.parse(text);
        return { sha: file.sha || null, data };
    }

    async pushToGithub() {
        const token = this.getGithubToken();
        if (!token) {
            this.syncState = 'needs-token';
            this.updateSyncBanner();
            return;
        }

        if (this.githubPushInFlight) {
            this.githubPushQueued = true;
            return;
        }

        this.githubPushInFlight = true;
        try {
            let lastError = null;

            for (let attempt = 0; attempt < 5; attempt++) {
                const remote = await this.fetchRemoteLibrary();
                const remoteSongs = remote.data && Array.isArray(remote.data.songs) ? remote.data.songs : [];
                const merged = SongSync.mergeSongLists(
                    remoteSongs,
                    this.songs,
                    this.knownSongKeys,
                    this.songBaselines
                );
                const chordColors = SongSync.mergeChordColors(
                    remote.data && remote.data.chordColors,
                    this.chordColors
                );
                const nextColorIndex = Math.max(
                    Number(remote.data && remote.data.nextColorIndex) || 0,
                    Number(this.nextColorIndex) || 0
                );
                this.githubSha = remote.sha;
                this.adoptMergedLibrary(merged.songs, chordColors, nextColorIndex, merged.baselineUpdates);

                const remoteSig = SongSync.librarySignature(
                    remoteSongs,
                    remote.data && remote.data.chordColors,
                    remote.data && remote.data.nextColorIndex
                );
                const mergedSig = SongSync.librarySignature(merged.songs, chordColors, nextColorIndex);
                if (mergedSig === remoteSig) {
                    this.markLibrarySynced(merged.songs);
                    this.syncState = 'ok';
                    this.updateSyncBanner();
                    return;
                }

                const payload = this.encodeBase64(JSON.stringify({
                    updatedAt: new Date().toISOString(),
                    songs: merged.songs,
                    chordColors,
                    nextColorIndex
                }, null, 2));
                const body = {
                    message: 'Update songs',
                    content: payload,
                    branch: this.github.branch
                };
                if (remote.sha) body.sha = remote.sha;

                const response = await fetch(this.githubWriteUrl(), {
                    method: 'PUT',
                    headers: {
                        ...this.githubHeaders(),
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(body)
                });

                if (response.ok) {
                    const saved = await response.json();
                    this.githubSha = saved.content && saved.content.sha;
                    this.markLibrarySynced(merged.songs);
                    this.syncState = 'ok';
                    this.updateSyncBanner();
                    return;
                }

                const conflict = response.status === 409 || response.status === 422;
                lastError = await this.readGithubError(response);
                if (!conflict) {
                    throw new Error(lastError);
                }
                await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
            }

            throw new Error('Could not save to GitHub. Tap Done or Save again.');
        } finally {
            this.githubPushInFlight = false;
            if (this.githubPushQueued) {
                this.githubPushQueued = false;
                await this.pushToGithub();
            }
        }
    }

    onScanImageChosen(event) {
        const file = event.target.files && event.target.files[0];
        if (file) this.setScanFile(file);
    }

    onScanPaste(event) {
        if (this.currentView !== 'scan') return;
        const data = event.clipboardData;
        if (!data) return;
        const items = data.items;
        if (items) {
            for (const item of items) {
                if (!item.type || !item.type.startsWith('image/')) continue;
                const file = item.getAsFile();
                if (!file) continue;
                event.preventDefault();
                this.setScanFile(file);
                return;
            }
        }
        if (this.fillLinkFromText(this.clipboardText(data))) event.preventDefault();
    }

    clipboardText(data) {
        if (!data || !data.getData) return '';
        const uriList = data.getData('text/uri-list') || '';
        const uri = uriList.split(/\r?\n/).map((line) => line.trim()).find((line) => line && !line.startsWith('#'));
        return uri || data.getData('text/plain') || '';
    }

    fillLinkFromText(text) {
        const input = document.getElementById('linkImportInput');
        const url = LinkCharts.parsePublicHttpUrl(text, window.location.origin);
        if (!url || !input) return false;
        input.value = url.href;
        this.setLinkStatus('');
        input.focus();
        return true;
    }

    async pasteScanImage() {
        if (!navigator.clipboard || !navigator.clipboard.read) {
            this.setScanStatus('Pasting is not available in this browser. Choose a photo instead.');
            return;
        }
        try {
            const items = await navigator.clipboard.read();
            for (const item of items) {
                const type = (item.types || []).find((name) => name.startsWith('image/'));
                if (!type) continue;
                const blob = await item.getType(type);
                const file = new File([blob], 'pasted-image', { type: blob.type || type });
                this.setScanFile(file);
                return;
            }
            const textType = (item) => (item.types || []).find((name) => name === 'text/plain' || name === 'text/uri-list');
            for (const item of items) {
                const type = textType(item);
                if (!type) continue;
                const blob = await item.getType(type);
                if (this.fillLinkFromText(await blob.text())) {
                    this.setScanStatus('');
                    return;
                }
            }
            this.setScanStatus('No image on the clipboard.');
        } catch (error) {
            try {
                const text = navigator.clipboard.readText ? await navigator.clipboard.readText() : '';
                if (this.fillLinkFromText(text)) {
                    this.setScanStatus('');
                    return;
                }
            } catch (textError) {
                this.setScanStatus('Could not paste. Copy an image, then tap Paste again.');
                return;
            }
            this.setScanStatus('No image on the clipboard.');
        }
    }

    setScanFile(file) {
        this.scanFile = file || null;
        const preview = document.getElementById('scanPreview');
        const readBtn = document.getElementById('scanReadBtn');
        if (this.scanPreviewUrl) {
            URL.revokeObjectURL(this.scanPreviewUrl);
            this.scanPreviewUrl = '';
        }
        if (!file) {
            preview.hidden = true;
            preview.removeAttribute('src');
            readBtn.disabled = true;
            return;
        }
        this.scanPreviewUrl = URL.createObjectURL(file);
        preview.src = this.scanPreviewUrl;
        preview.hidden = false;
        readBtn.disabled = false;
        this.setScanStatus('Image ready. Tap Read chords.');
    }

    shiftScanChords(steps) {
        if (!this.scanChart || !steps) return;
        this.scanSemitones = (this.scanSemitones || 0) + steps;
        this.renderScanChart();
    }

    resetScanChords() {
        if (!this.scanChart || !this.scanSemitones) return;
        this.scanSemitones = 0;
        this.renderScanChart();
    }

    syncScanControls() {
        const hasChart = Array.isArray(this.scanChart) && this.scanChart.length > 0;
        const steps = this.scanSemitones || 0;
        const saveBtn = document.getElementById('scanSaveBtn');
        const resetBtn = document.getElementById('scanResetBtn');
        if (saveBtn) saveBtn.disabled = !hasChart || this.scanBusy;
        if (resetBtn) resetBtn.disabled = !hasChart || steps === 0;
    }

    songFromScanChart() {
        const chart = this.scanChart;
        if (!Array.isArray(chart) || !chart.length) return null;
        const steps = this.scanSemitones || 0;
        let lyrics = '';
        const annotations = [];
        chart.forEach((line) => {
            const pieces = [];
            const words = Array.isArray(line.words) ? line.words : [];
            if (words.length) {
                words.forEach((word) => {
                    const text = String(word?.text || '').replace(/\s+/g, ' ').trim();
                    if (!text) return;
                    pieces.push({ text, chords: Array.isArray(word.chords) ? word.chords : [] });
                });
            } else if (Array.isArray(line.chords) && line.chords.length) {
                line.chords.forEach((chord) => pieces.push({ text: '·', chords: [chord] }));
            }
            if (!pieces.length) return;
            if (lyrics) lyrics += '\n';
            pieces.forEach((piece, index) => {
                if (index) lyrics += ' ';
                const start = lyrics.length;
                lyrics += piece.text;
                const names = piece.chords
                    .map((name) => MusicTheory.transposeChordName(name, steps))
                    .filter(Boolean);
                if (names.length) annotations.push({ chord: names.join(' '), start, end: lyrics.length });
            });
        });
        if (!lyrics.trim()) return null;
        const rtl = /[\u0600-\u06FF]/.test(lyrics);
        return {
            title: '',
            artist: '',
            lyrics,
            annotations,
            textAlign: rtl ? 'right' : 'left',
            scale: '',
            timeTop: 4,
            timeBottom: 4,
            tempo: '',
            lyricTheme: 'light',
            chordsLocked: false,
            downbeats: [],
            videoSeconds: 60,
            videoStillSeconds: 7,
            videoEndStillSeconds: 7,
            chordColors: {},
            createdAt: new Date().toISOString(),
            id: SongSync.createSongId()
        };
    }

    saveScanSong() {
        const song = this.songFromScanChart();
        if (!song) {
            this.setScanStatus('Read a photo before saving.');
            return;
        }
        const entered = window.prompt('Song name');
        if (entered == null) return;
        const title = entered.trim();
        if (!title) {
            alert('Please enter a song name');
            return;
        }
        song.title = title;
        this.songs.push(song);
        this.editingIndex = this.songs.length - 1;
        this.currentSong = song;
        this.saveData();
        this.renderSongList();
        this.populateLiveSongSelect();
        this.setScanStatus(`Saved “${title}”. It is in the song list and in Live mode.`);
    }

    setScanStatus(text) {
        const status = document.getElementById('scanStatus');
        if (status) status.textContent = text || '';
    }

    setLinkStatus(text) {
        const status = document.getElementById('linkImportStatus');
        if (status) status.textContent = text || '';
    }

    pasteLink() {
        const input = document.getElementById('linkImportInput');
        if (!input) return;
        const previous = input.value;
        window.focus();
        input.focus();
        const clip = navigator.clipboard;
        if (!clip || !clip.readText) {
            this.setLinkStatus('Pasting is not available. Tap the field and paste the link.');
            return;
        }
        // Call this in the tap, before any wait, so the phone can allow the paste.
        let finished = false;
        const timer = setTimeout(() => {
            if (!finished) this.setLinkStatus('Allow paste to replace the link.');
        }, 700);
        const finish = (text) => {
            if (finished) return;
            if (this.fillLinkFromText(text)) {
                finished = true;
                clearTimeout(timer);
                return;
            }
            if (text == null) return;
            finished = true;
            clearTimeout(timer);
            input.value = previous;
            this.setLinkStatus(String(text || '').trim() ? 'The clipboard is not a link.' : 'Could not read the copied link. Tap the field and choose Paste.');
        };
        clip.readText().then((text) => {
            if (this.fillLinkFromText(text)) {
                finish(text);
                return;
            }
            if (!clip.read) {
                finish(text);
                return;
            }
            this.readClipboardItems().then((extra) => finish(extra || text)).catch(() => finish(text));
        }).catch(() => {
            if (!clip.read) {
                finish('');
                return;
            }
            this.readClipboardItems().then((extra) => finish(extra)).catch(() => finish(''));
        });
    }

    async readClipboardItems() {
        const items = await navigator.clipboard.read();
        const chunks = [];
        for (const item of items) {
            const types = item.types || [];
            for (const type of ['text/uri-list', 'text/plain', 'text/html']) {
                if (!types.includes(type)) continue;
                chunks.push(await (await item.getType(type)).text());
            }
        }
        return chunks.join('\n');
    }

    async fetchLinkText(href, timeoutMs, headers) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const response = await fetch(href, {
                method: 'GET',
                signal: controller.signal,
                headers,
                redirect: 'follow',
                credentials: 'omit',
                mode: 'cors'
            });
            if (response.status === 429) {
                const busy = new Error('The reader is busy. Wait a moment and try the link again.');
                busy.code = 'busy';
                throw busy;
            }
            if (!response.ok) return '';
            const text = await response.text();
            return text.length > 1500000 ? text.slice(0, 1500000) : text;
        } catch (error) {
            if (error && error.code === 'busy') throw error;
            return '';
        } finally {
            clearTimeout(timer);
        }
    }

    async readLinkSources(url) {
        const sources = [];
        const take = async (href, timeoutMs, headers) => {
            const text = await this.fetchLinkText(href, timeoutMs, headers);
            if (text) sources.push(text);
            const sheet = LinkCharts.parseSheetSource(sources);
            return { text, found: !!(sheet && sheet.chordCount) };
        };
        const direct = await take(url.href, 12000, {
            Accept: 'text/html, text/plain;q=0.9, */*;q=0.8'
        });
        if (!direct.found) {
            const reader = `https://r.jina.ai/${url.href}`;
            // The plain reader fails on some hosts (laminor answers HTTP/3 in a way
            // that reader rejects). An empty result skips straight to the browser
            // engine; a page with no chords still tries the markdown reader first.
            const html = await take(reader, 20000, {
                Accept: 'text/html',
                'X-Return-Format': 'html',
                'X-No-Cache': 'true'
            });
            if (!html.found && html.text) {
                await take(reader, 20000, {
                    Accept: 'text/plain',
                    'X-Return-Format': 'markdown'
                });
            }
            const sheet = LinkCharts.parseSheetSource(sources);
            if (!sheet || !sheet.chordCount) {
                const browser = await take(reader, 28000, {
                    Accept: 'text/plain',
                    'X-Return-Format': 'text',
                    'X-Engine': 'browser'
                });
                if (!browser.found) {
                    await take(reader, 28000, {
                        Accept: 'text/plain',
                        'X-Return-Format': 'markdown',
                        'X-Engine': 'browser'
                    });
                }
            }
        }
        if (!sources.length) {
            throw new Error('Could not open that link. The site may be blocking it.');
        }
        return sources;
    }

    renderLiveSheet() {
        const song = this.currentSong;
        if (!song?.sheet?.lines) return;
        this.sheetView = true;
        const right = song.textAlign === 'right' || song.sheet.align === 'right';
        const display = document.getElementById('lyricsDisplay');
        if (display) {
            display.classList.add('is-sheet');
            display.classList.toggle('align-right', right);
            display.classList.toggle('align-left', !right);
            display.classList.toggle('rtl', right);
        }
        this.updateLyricsHeading();
        this.applyLyricVisibility();
        const sectionOverlay = document.getElementById('lyricSectionOverlay');
        const splitOverlay = document.getElementById('lyricSplitOverlay');
        if (sectionOverlay) sectionOverlay.replaceChildren();
        if (splitOverlay) splitOverlay.replaceChildren();
        const content = document.getElementById('lyricsContent');
        if (!content) return;
        content.replaceChildren();
        this.appendSheetLines(content, song.sheet, this.liveTransposeOffset || 0);
    }

    appendSheetLines(host, sheet, steps, showTitle) {
        if (!host || !sheet) return;
        host.classList.toggle('is-left', sheet.align === 'left');
        host.classList.toggle('is-right', sheet.align !== 'left');
        if (showTitle && sheet.title) {
            const title = document.createElement('div');
            title.className = 'link-sheet-title';
            const artist = (sheet.artist || '').trim();
            title.textContent = artist ? `${sheet.title} — ${artist}` : sheet.title;
            title.dir = /[\u0600-\u06FF]/.test(title.textContent) ? 'rtl' : 'ltr';
            host.appendChild(title);
        }
        (sheet.lines || []).forEach((line) => {
            if (line.kind === 'blank') {
                const gap = document.createElement('div');
                gap.className = 'link-sheet-gap';
                host.appendChild(gap);
                return;
            }
            if (line.kind === 'chords') {
                host.appendChild(this.sheetChordLine(line, steps));
                return;
            }
            if (line.kind === 'lyric') host.appendChild(this.sheetLyricLine(line));
        });
    }

    appendSheetGap(parent, text) {
        const value = String(text || '');
        if (!value) return;
        if (/^ +$/.test(value)) {
            const gap = document.createElement('span');
            gap.className = 'link-spaces';
            gap.textContent = value;
            parent.appendChild(gap);
            return;
        }
        parent.appendChild(document.createTextNode(value));
    }

    sheetChordLine(line, steps) {
        const row = document.createElement('div');
        row.className = 'link-chord-line';
        const source = String(line.source || '');
        let cursor = 0;
        (line.placements || []).forEach((chord) => {
            const col = Number(chord.col) || 0;
            if (col > cursor) this.appendSheetGap(row, source.slice(cursor, col) || ' '.repeat(col - cursor));
            else if (col < cursor) this.appendSheetGap(row, ' ');
            const span = document.createElement('span');
            span.className = 'link-chord';
            span.dir = 'ltr';
            const original = String(chord.name || '');
            const shown = steps ? (MusicTheory.transposeChordName(original, steps) || original) : original;
            span.dataset.chord = shown;
            span.textContent = shown;
            row.appendChild(span);
            cursor = Math.max(cursor, col + original.length);
        });
        if (cursor < source.length) this.appendSheetGap(row, source.slice(cursor));
        return row;
    }

    sheetLyricLine(line) {
        const row = document.createElement('div');
        row.className = 'link-lyric-line';
        const source = String(line.source != null ? line.source : (line.text || ''));
        source.split('*').forEach((part, index) => {
            if (index) {
                const tick = document.createElement('i');
                tick.className = 'link-tick';
                tick.setAttribute('aria-hidden', 'true');
                row.appendChild(tick);
            }
            if (part) row.appendChild(document.createTextNode(part));
        });
        return row;
    }

    retargetChordLine(line, steps) {
        const source = String(line.source || '');
        let cursor = 0;
        let out = '';
        const placements = [];
        (line.placements || []).forEach((chord) => {
            const col = Number(chord.col) || 0;
            if (col > cursor) out += source.slice(cursor, col) || ' '.repeat(col - cursor);
            else if (col < cursor && out && !out.endsWith(' ')) out += ' ';
            const original = String(chord.name || '');
            const name = steps ? (MusicTheory.transposeChordName(original, steps) || original) : original;
            placements.push({ name, col: out.length });
            out += name;
            cursor = Math.max(cursor, col + original.length);
        });
        if (cursor < source.length) out += source.slice(cursor);
        return { kind: 'chords', source: out, placements };
    }

    renderLinkSheet() {
        const host = document.getElementById('linkSheet');
        const sheet = this.linkSheet;
        if (!host || !sheet) return;
        host.hidden = false;
        host.replaceChildren();
        this.appendSheetLines(host, sheet, this.linkSemitones || 0, true);
        host.scrollIntoView({ block: 'nearest' });
        this.syncLinkControls();
    }

    syncLinkControls() {
        const hasSheet = !!(this.linkSheet && this.linkSheet.lines && this.linkSheet.lines.length);
        const steps = this.linkSemitones || 0;
        const tools = document.getElementById('linkSheetTools');
        const label = document.getElementById('linkIntervalLabel');
        const resetBtn = document.getElementById('linkResetBtn');
        const saveBtn = document.getElementById('linkSaveBtn');
        if (tools) tools.hidden = !hasSheet;
        if (label) label.textContent = steps === 0 ? 'Original' : (steps > 0 ? `+${steps}` : `−${Math.abs(steps)}`);
        if (resetBtn) resetBtn.disabled = !hasSheet || steps === 0;
        if (saveBtn) saveBtn.disabled = !hasSheet || this.linkBusy;
    }

    shiftLinkChords(steps) {
        if (!this.linkSheet || !steps) return;
        this.linkSemitones = (this.linkSemitones || 0) + steps;
        this.renderLinkSheet();
    }

    resetLinkChords() {
        if (!this.linkSheet || !this.linkSemitones) return;
        this.linkSemitones = 0;
        this.renderLinkSheet();
    }

    songFromLinkSheet() {
        const sheet = this.linkSheet;
        if (!sheet || !Array.isArray(sheet.lines) || !sheet.lines.length) return null;
        const steps = this.linkSemitones || 0;
        const lines = sheet.lines.map((line) => (
            line.kind === 'chords' ? this.retargetChordLine(line, steps) : JSON.parse(JSON.stringify(line))
        ));
        const chordCount = lines.reduce((sum, line) => sum + (line.kind === 'chords' ? line.placements.length : 0), 0);
        const lyrics = lines.filter((line) => line.kind === 'lyric' && line.text).map((line) => line.text).join('\n') || '·';
        const align = sheet.align === 'left' ? 'left' : 'right';
        return {
            title: '',
            artist: sheet.artist || '',
            lyrics,
            annotations: [],
            sheet: { lines, chordCount, align },
            textAlign: align,
            scale: '',
            timeTop: 4,
            timeBottom: 4,
            tempo: '',
            lyricTheme: 'light',
            chordsLocked: false,
            splits: [],
            downbeats: [],
            videoSeconds: 60,
            videoStillSeconds: 7,
            videoEndStillSeconds: 7,
            chordColors: {},
            createdAt: new Date().toISOString(),
            id: SongSync.createSongId()
        };
    }

    saveLinkSong() {
        const song = this.songFromLinkSheet();
        if (!song) {
            this.setLinkStatus('Show a chart before saving.');
            return;
        }
        const suggested = (this.linkSheet && this.linkSheet.title) || '';
        const entered = window.prompt('Song name', suggested);
        if (entered == null) return;
        const title = entered.trim();
        if (!title) {
            alert('Please enter a song name');
            return;
        }
        song.title = title;
        this.songs.push(song);
        this.editingIndex = this.songs.length - 1;
        this.currentSong = song;
        this.saveData();
        this.renderSongList();
        this.populateLiveSongSelect();
        this.setLinkStatus(`Saved “${title}”. It is in the song list and in Live mode.`);
    }

    async importFromLink() {
        if (this.linkBusy) return;
        const input = document.getElementById('linkImportInput');
        const button = document.getElementById('linkImportBtn');
        const url = LinkCharts.parsePublicHttpUrl(input && input.value, window.location.origin);
        if (!url) {
            this.setLinkStatus('Enter a link, like https://…');
            if (input) input.focus();
            return;
        }
        this.linkBusy = true;
        this.linkSheet = null;
        this.linkSemitones = 0;
        if (button) button.disabled = true;
        this.syncLinkControls();
        this.setLinkStatus('Reading the page…');
        const sheetHost = document.getElementById('linkSheet');
        if (sheetHost) {
            sheetHost.hidden = true;
            sheetHost.replaceChildren();
        }
        try {
            const sources = await this.readLinkSources(url);
            const sheet = LinkCharts.parseSheetSource(sources);
            if (!sheet) {
                this.setLinkStatus('No lyrics or chords were found on that page.');
                return;
            }
            this.linkSheet = sheet;
            this.linkSemitones = 0;
            this.renderLinkSheet();
            this.setLinkStatus('');
        } catch (error) {
            this.linkSheet = null;
            this.setLinkStatus((error && error.message) || 'Could not read that page.');
        } finally {
            this.linkBusy = false;
            if (button) button.disabled = false;
            this.syncLinkControls();
        }
    }

    async ensureTesseract() {
        if (window.Tesseract) return window.Tesseract;
        await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Could not load the text reader. Check your connection and try again.'));
            document.head.appendChild(script);
        });
        if (!window.Tesseract) throw new Error('Could not load the text reader.');
        return window.Tesseract;
    }

    async readScanImage() {
        if (!this.scanFile || this.scanBusy) return;
        this.scanBusy = true;
        const readBtn = document.getElementById('scanReadBtn');
        readBtn.disabled = true;
        document.getElementById('scanResult').hidden = true;
        this.scanChart = null;
        this.scanSemitones = 0;
        this.syncScanControls();
        try {
            this.setScanStatus('Preparing the photo…');
            const image = await createImageBitmap(this.scanFile);
            const scale = this.scanRenderScale(image);
            const strips = this.scanStrips(image, scale);
            const separate = this.scanUsesSeparateColors(image);
            const tiny = separate ? this.readTinyScanChords(image) : null;
            const useTiny = !!(tiny && tiny.medianHeight <= 12 && tiny.words.length >= 8);
            const Tesseract = await this.ensureTesseract();
            const chordWhitelist = 'ABCDEFGabcdefgmM#b/0123456789ijnsuo';
            const chordWorker = useTiny ? null : await this.createScanWorker(
                Tesseract,
                separate ? 'eng' : 'fas+eng',
                separate ? '11' : '4',
                separate ? chordWhitelist : ''
            );
            const lyricWorker = separate
                ? await this.createScanWorker(Tesseract, 'fas', '6', '')
                : null;
            const chordWords = [];
            const lyricWords = [];
            try {
                if (useTiny) {
                    this.setScanStatus('Reading chords…');
                    tiny.words.forEach((word) => {
                        chordWords.push({
                            text: word.text,
                            confidence: 90,
                            x0: word.x0 * scale,
                            x1: word.x1 * scale,
                            y0: word.y0 * scale,
                            y1: word.y1 * scale
                        });
                    });
                }
                for (let i = 0; i < strips.length; i += 1) {
                    const strip = strips[i];
                    const rendered = this.renderScanStrip(image, strip, scale, separate);
                    const ownStart = strip.ownY * scale;
                    const ownEnd = strip.ownEnd * scale;
                    if (!useTiny) {
                        this.scanOcrLabel = `Reading chords (${i + 1}/${strips.length})`;
                        chordWords.push(...this.ownScanWords(
                            this.offsetScanWords(
                                await this.recognizeScanCanvas(chordWorker, rendered.chordCanvas),
                                strip.y * scale,
                                rendered.pad
                            ),
                            ownStart,
                            ownEnd
                        ));
                    }
                    if (lyricWorker) {
                        this.scanOcrLabel = `Reading lyrics (${i + 1}/${strips.length})`;
                        lyricWords.push(...this.ownScanWords(
                            this.offsetScanWords(
                                await this.recognizeScanCanvas(lyricWorker, rendered.lyricCanvas),
                                strip.y * scale,
                                rendered.pad
                            ),
                            ownStart,
                            ownEnd
                        ));
                    }
                }
            } finally {
                image.close?.();
                if (chordWorker) await chordWorker.terminate();
                if (lyricWorker) await lyricWorker.terminate();
            }
            this.scanChart = this.buildScanChart(chordWords, lyricWorker ? lyricWords : chordWords, !separate);
            this.scanSemitones = 0;
            if (!this.scanChart.length) {
                this.setScanStatus('No lyrics or chords were found in that photo.');
                return;
            }
            const chordCount = this.scanChart.reduce((sum, line) => sum + line.words.reduce((n, word) => n + word.chords.length, 0) + (line.chords?.length || 0), 0);
            this.setScanStatus(chordCount
                ? `Found ${chordCount} chord${chordCount === 1 ? '' : 's'}.`
                : 'Lyrics were found, but no chords could be read.');
            document.getElementById('scanResult').hidden = false;
            this.renderScanChart();
        } catch (error) {
            console.error(error);
            this.setScanStatus(error.message || 'Could not read that photo.');
        } finally {
            this.scanBusy = false;
            readBtn.disabled = !this.scanFile;
        }
    }

    readTinyScanChords(image) {
        const width = image.width;
        const height = image.height;
        if (!width || !height || height < width * 2) return null;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(image, 0, 0);
        const src = ctx.getImageData(0, 0, width, height).data;
        const levelAt = (x, y) => {
            const i = (y * width + x) * 4;
            const r = src[i];
            const g = src[i + 1];
            const b = src[i + 2];
            const a = src[i + 3];
            if (a < 40) return 0;
            const margin = r - Math.max(g, b);
            if (r > 180 && margin > 60) return 2;
            if (r > 155 && margin > 35) return 1;
            return 0;
        };
        const seen = new Uint8Array(width * height);
        const comps = [];
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                if (!levelAt(x, y) || seen[y * width + x]) continue;
                const queue = [[x, y]];
                seen[y * width + x] = 1;
                const cells = [];
                while (queue.length) {
                    const [cx, cy] = queue.pop();
                    if (levelAt(cx, cy) === 2) cells.push([cx, cy]);
                    for (let dy = -1; dy <= 1; dy += 1) {
                        for (let dx = -1; dx <= 1; dx += 1) {
                            if (!dx && !dy) continue;
                            const nx = cx + dx;
                            const ny = cy + dy;
                            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                            const ni = ny * width + nx;
                            if (seen[ni] || !levelAt(nx, ny)) continue;
                            seen[ni] = 1;
                            queue.push([nx, ny]);
                        }
                    }
                }
                if (cells.length < 5) continue;
                let minx = cells[0][0];
                let maxx = minx;
                let miny = cells[0][1];
                let maxy = miny;
                cells.forEach(([px, py]) => {
                    if (px < minx) minx = px;
                    if (px > maxx) maxx = px;
                    if (py < miny) miny = py;
                    if (py > maxy) maxy = py;
                });
                if (maxx - minx <= 1 && maxy - miny >= 7) continue;
                comps.push({ x0: minx, y0: miny, x1: maxx, y1: maxy, cells });
            }
        }
        if (comps.length < 8) return null;
        const heights = comps.map((comp) => comp.y1 - comp.y0 + 1).sort((a, b) => a - b);
        const medianHeight = heights[Math.floor(heights.length / 2)] || 0;
        const gridOf = (cells, x0, y0, x1, y1) => {
            const ink = new Set(cells.map(([px, py]) => `${px},${py}`));
            const rows = [];
            for (let yy = y0; yy <= y1; yy += 1) {
                let row = '';
                for (let xx = x0; xx <= x1; xx += 1) row += ink.has(`${xx},${yy}`) ? '#' : '.';
                rows.push(row);
            }
            return rows;
        };
        const rect = (rows) => {
            const kept = rows.filter((row) => row);
            if (!kept.length) return [];
            const w = Math.max(...kept.map((row) => row.length));
            return kept.map((row) => row.padEnd(w, '.').slice(0, w));
        };
        const trim = (rows) => {
            const boxed = rect(rows.filter((row) => row.includes('#')));
            if (!boxed.length) return [];
            const w = boxed[0].length;
            let a = w;
            let b = -1;
            boxed.forEach((row) => {
                for (let i = 0; i < w; i += 1) {
                    if (row[i] === '#') {
                        if (i < a) a = i;
                        if (i > b) b = i;
                    }
                }
            });
            if (b < a) return [];
            return boxed.map((row) => row.slice(a, b + 1));
        };
        const looksM = (grid) => {
            const rows = trim(grid);
            if (!rows.length) return false;
            const h = rows.length;
            const w = rows[0].length;
            if (w < 4 || w > 7 || h > w + 2) return false;
            if ((rows[0].split('#').length - 1) / w < 0.55) return false;
            const lower = rows.slice(Math.max(1, Math.floor(h / 3)));
            let peaks = 0;
            let inside = false;
            const thr = Math.max(1, lower.length * 0.45);
            for (let x = 0; x < w; x += 1) {
                let ink = 0;
                lower.forEach((row) => { if (row[x] === '#') ink += 1; });
                if (ink >= thr) {
                    if (!inside) peaks += 1;
                    inside = true;
                } else inside = false;
            }
            return peaks >= 3;
        };
        const toBits = (grid) => {
            const rows = rect(grid);
            const h = rows.length;
            const w = rows[0].length;
            const bits = [];
            for (let y = 0; y < 12; y += 1) {
                const sy = Math.min(h - 1, Math.floor((y + 0.5) * h / 12));
                const row = [];
                for (let x = 0; x < 8; x += 1) {
                    const sx = Math.min(w - 1, Math.floor((x + 0.5) * w / 8));
                    row.push(rows[sy][sx] === '#' ? 1 : 0);
                }
                bits.push(row);
            }
            return bits;
        };
        if (!this.scanLetterTemplates) {
            const exemplars = {
                G: ['####/#.../#.##/#..#/####', '####/#..#/#.##/#..#/####', '.##./#..#/#.../#.##/#..#/.##.', '.##./#..#/#.../#.##/##.#/.##.', '.###/#..#/#.##/#..#/####', '.##./#..#/#.../#.##/#..#/.###'],
                C: ['####/#..#/#.../#..#/####', '####/#.../#.../#..#/###.', '####/#..#/#.../#..#/.###', '.##./#..#/#.../#.../#..#/.##.'],
                m: ['#####/#.#.#/#.#.#/#.#.#', '######/#..#.#/#..#.#/#.#.#'],
                Y: ['#..#/#.#./.##./.#../.#..', '#..#/####/.##./.##./.##.', '#..#/#.##/.##./.##./.##.', '#.#/#.#/##./.#./.#.', '#..#/.#.#/.##./..#./..#.'],
                b: ['#../##./#.#/#.#/#.#/##.', '#../#../###/#.#/#.#/###', '#../#../###/#../#.#/###'],
                A: ['.##./.##./##.#/####/#..#', '.##./.##./#.#./####/#..#', '.#../.##./.##./####/####/#..#', '.#../.##./###./####/#..#/...#'],
                F: ['###/#../##./#../#..', '###/#../###/#../#..'],
                B: ['###/#.#/###/#.#/#.#/##.', '###/#.#/###/#.#/#.#', '####/#..#/####/#..#/####']
            };
            this.scanLetterTemplates = [];
            Object.entries(exemplars).forEach(([label, list]) => {
                list.forEach((sample) => {
                    this.scanLetterTemplates.push({ label, bits: toBits(sample.split('/')) });
                });
            });
        }
        const templates = this.scanLetterTemplates;
        const ham = (a, b) => {
            let d = 0;
            for (let y = 0; y < a.length; y += 1) {
                for (let x = 0; x < a[y].length; x += 1) if (a[y][x] !== b[y][x]) d += 1;
            }
            return d;
        };
        const holeCount = (grid) => {
            const rows = trim(grid);
            if (!rows.length) return 0;
            const h = rows.length;
            const w = rows[0].length;
            const empty = rows.map((row) => row.split('').map((ch) => ch === '.'));
            const visited = empty.map((row) => row.map(() => false));
            const queue = [];
            const push = (x, y) => {
                if (empty[y][x] && !visited[y][x]) {
                    visited[y][x] = true;
                    queue.push([x, y]);
                }
            };
            for (let x = 0; x < w; x += 1) { push(x, 0); push(x, h - 1); }
            for (let y = 0; y < h; y += 1) { push(0, y); push(w - 1, y); }
            const flood = () => {
                while (queue.length) {
                    const [x, y] = queue.pop();
                    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
                        const nx = x + dx;
                        const ny = y + dy;
                        if (nx >= 0 && ny >= 0 && nx < w && ny < h) push(nx, ny);
                    });
                }
            };
            flood();
            let count = 0;
            for (let y = 0; y < h; y += 1) {
                for (let x = 0; x < w; x += 1) {
                    if (!empty[y][x] || visited[y][x]) continue;
                    count += 1;
                    push(x, y);
                    flood();
                }
            }
            return count;
        };
        const spurScore = (grid) => {
            const rows = trim(grid);
            if (!rows.length) return 0;
            const h = rows.length;
            const w = rows[0].length;
            const y0 = Math.floor(h / 3);
            const y1 = Math.max(y0 + 1, Math.floor((2 * h) / 3));
            const x0 = Math.max(0, w - 2);
            let ink = 0;
            for (let y = y0; y < y1; y += 1) {
                for (let x = x0; x < w; x += 1) if (rows[y][x] === '#') ink += 1;
            }
            return ink;
        };
        const best = (grid, allow) => {
            const bits = toBits(grid);
            const scored = templates
                .filter((item) => !allow || allow.includes(item.label))
                .map((item) => ({ d: ham(bits, item.bits), label: item.label }))
                .sort((a, b) => a.d - b.d);
            let { d, label } = scored[0];
            const by = {};
            scored.forEach((item) => { if (by[item.label] == null) by[item.label] = item.d; });
            if ((label === 'G' || label === 'C') && by.G != null && by.C != null && Math.abs(by.G - by.C) <= 10) {
                label = spurScore(grid) >= 2 ? 'G' : 'C';
                d = by[label];
            }
            const holes = holeCount(grid);
            const rows = trim(grid);
            const glyphWidth = rows.length ? rows[0].length : 0;
            if (label === 'B' && holes === 0) {
                const next = scored.find((item) => item.label !== 'B');
                if (next) { label = next.label; d = next.d; }
            } else if (holes >= 2 && glyphWidth <= 6 && label !== 'B') {
                label = 'B';
            }
            return { label, d };
        };
        const readBlob = (grid) => {
            let rows = trim(grid);
            if (!rows.length) return '';
            if (looksM(rows)) return 'm';
            const letters = [];
            for (let guard = 0; rows.length && guard < 6; guard += 1) {
                const w = rows[0].length;
                if (w <= 5) {
                    const match = best(rows);
                    letters.push(match.d <= 34 ? match.label : '?');
                    break;
                }
                let found = null;
                const maxWidth = Math.min(7, w - 2);
                for (let width = 3; width <= maxWidth; width += 1) {
                    const piece = trim(rows.map((row) => row.slice(w - width)));
                    const left = trim(rows.map((row) => row.slice(0, w - width)));
                    if (!piece.length || piece[0].length < 2 || !left.length) continue;
                    const pieceMatch = looksM(piece) ? { label: 'm', d: 0 } : best(piece, ['Y', 'b']);
                    const leftMatch = best(left);
                    const leftM = looksM(left) || (leftMatch.label === 'm' && leftMatch.d <= 18);
                    const leftB = holeCount(left) >= 2 && left[0].length <= 6;
                    const cut = w - width;
                    let body = 0;
                    for (let y = Math.floor(rows.length / 3); y < rows.length; y += 1) {
                        if (rows[y][Math.min(cut, w - 1)] === '#') body += 1;
                    }
                    let score = pieceMatch.d + body * 4;
                    if (leftM) score -= 18;
                    if (leftB) score -= 12;
                    if (leftMatch.d > 36 && !leftM && !leftB) score += 40;
                    const allowD = (leftM || leftB) ? 40 : 30;
                    if (pieceMatch.d <= allowD && (!found || score < found.score)) {
                        found = { score, width, label: pieceMatch.label, d: pieceMatch.d };
                    }
                }
                const whole = best(rows);
                if (found && (whole.d > found.d + 4 || w >= 7)) {
                    letters.push(found.label);
                    rows = trim(rows.map((row) => row.slice(0, row.length - found.width)));
                    continue;
                }
                letters.push(whole.d <= 36 ? whole.label : '?');
                break;
            }
            return letters.reverse().join('');
        };
        const mergedGrid = (parts) => {
            const x0 = Math.min(...parts.map((part) => part.x0));
            const x1 = Math.max(...parts.map((part) => part.x1));
            const y0 = Math.min(...parts.map((part) => part.y0));
            const y1 = Math.max(...parts.map((part) => part.y1));
            const cells = parts.flatMap((part) => part.cells);
            return gridOf(cells, x0, y0, x1, y1);
        };
        comps.sort((a, b) => ((a.y0 + a.y1) / 2) - ((b.y0 + b.y1) / 2) || a.x0 - b.x0);
        const rows = [];
        comps.forEach((comp) => {
            const cy = (comp.y0 + comp.y1) / 2;
            const row = rows.find((item) => Math.abs(item.cy - cy) <= 3.2);
            if (row) {
                row.items.push(comp);
                row.cy = row.items.reduce((sum, item) => sum + (item.y0 + item.y1) / 2, 0) / row.items.length;
            } else rows.push({ cy, items: [comp] });
        });
        const words = [];
        rows.forEach((row) => {
            const items = row.items.slice().sort((a, b) => a.x0 - b.x0);
            const letters = [];
            items.forEach((comp) => {
                const prev = letters[letters.length - 1];
                if (prev && comp.x0 - prev.x1 - 1 <= 1 && looksM(mergedGrid(prev.parts.concat(comp)))) {
                    prev.parts.push(comp);
                    prev.x1 = comp.x1;
                    return;
                }
                letters.push({ parts: [comp], x0: comp.x0, x1: comp.x1 });
            });
            const groups = [];
            letters.forEach((letter) => {
                const prev = groups[groups.length - 1];
                const last = prev && prev[prev.length - 1];
                if (last && letter.x0 - last.x1 - 1 >= 3) groups.push([letter]);
                else if (prev) prev.push(letter);
                else groups.push([letter]);
            });
            groups.forEach((group) => {
                const text = group.map((letter) => readBlob(mergedGrid(letter.parts))).join('');
                if (!/^[A-G][#b]?m?Y?$/.test(text)) return;
                const ys = group.flatMap((letter) => letter.parts.flatMap((part) => [part.y0, part.y1]));
                words.push({
                    text,
                    x0: group[0].x0,
                    x1: group[group.length - 1].x1,
                    y0: Math.min(...ys),
                    y1: Math.max(...ys)
                });
            });
        });
        return { words, medianHeight };
    }

    isScanRedPixel(r, g, b) {
        return r > 105 && r > g + 20 && r > b + 20 && g < 205 && b < 205;
    }

    scanRenderScale(image) {
        const minWidth = 1200;
        const maxWidth = 1500;
        if (!image?.width) return 1;
        if (image.width > maxWidth) return maxWidth / image.width;
        if (image.width < minWidth) return minWidth / image.width;
        return 1;
    }

    scanStrips(image, scale) {
        const full = image.height * scale;
        const windowPx = 1300;
        const overlapPx = 260;
        if (full <= windowPx + 80) {
            return [{ y: 0, h: image.height, ownY: 0, ownEnd: image.height }];
        }
        const ownSrc = Math.max(40, Math.round((windowPx - overlapPx) / scale));
        const padSrc = Math.max(16, Math.round((overlapPx / 2) / scale));
        const strips = [];
        for (let ownY = 0; ownY < image.height; ownY += ownSrc) {
            const ownEnd = Math.min(image.height, ownY + ownSrc);
            const y = Math.max(0, ownY - padSrc);
            const end = Math.min(image.height, ownEnd + padSrc);
            strips.push({ y, h: Math.max(1, end - y), ownY, ownEnd });
            if (ownEnd >= image.height) break;
        }
        return strips;
    }

    scanUsesSeparateColors(image) {
        const scale = Math.min(1, 360 / Math.max(1, image.width));
        const w = Math.max(1, Math.round(image.width * scale));
        const h = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingEnabled = scale < 0.99;
        ctx.drawImage(image, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        let red = 0;
        let dark = 0;
        for (let i = 0; i < data.length; i += 16) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            if (this.isScanRedPixel(r, g, b)) red += 1;
            else if ((r + g + b) < 400) dark += 1;
        }
        return red > 25 && red > dark * 0.035;
    }

    renderScanStrip(image, strip, scale, separate) {
        const pad = 24;
        const dw = Math.max(1, Math.round(image.width * scale));
        const dh = Math.max(1, Math.round(strip.h * scale));
        const base = document.createElement('canvas');
        base.width = dw + pad * 2;
        base.height = dh + pad * 2;
        const ctx = base.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, base.width, base.height);
        ctx.imageSmoothingEnabled = scale < 1.05;
        ctx.drawImage(image, 0, strip.y, image.width, strip.h, pad, pad, dw, dh);
        const src = ctx.getImageData(0, 0, base.width, base.height).data;
        const chordCanvas = document.createElement('canvas');
        chordCanvas.width = base.width;
        chordCanvas.height = base.height;
        const chordData = chordCanvas.getContext('2d').createImageData(base.width, base.height);
        let lyricCanvas = null;
        let lyricData = null;
        if (separate) {
            lyricCanvas = document.createElement('canvas');
            lyricCanvas.width = base.width;
            lyricCanvas.height = base.height;
            lyricData = lyricCanvas.getContext('2d').createImageData(base.width, base.height);
        }
        for (let i = 0; i < src.length; i += 4) {
            const r = src[i];
            const g = src[i + 1];
            const b = src[i + 2];
            const red = this.isScanRedPixel(r, g, b);
            const dark = (r + g + b) < 400 && !red;
            if (separate) {
                this.paintScanPixel(chordData.data, i, red);
                this.paintScanPixel(lyricData.data, i, dark);
            } else {
                this.paintScanPixel(chordData.data, i, red || dark);
            }
        }
        chordCanvas.getContext('2d').putImageData(chordData, 0, 0);
        if (lyricCanvas) lyricCanvas.getContext('2d').putImageData(lyricData, 0, 0);
        return { chordCanvas, lyricCanvas, pad };
    }

    paintScanPixel(data, index, on) {
        const value = on ? 0 : 255;
        data[index] = value;
        data[index + 1] = value;
        data[index + 2] = value;
        data[index + 3] = 255;
    }

    async createScanWorker(Tesseract, lang, psm, whitelist) {
        const worker = await Tesseract.createWorker(lang, 1, {
            logger: (message) => {
                const label = this.scanOcrLabel || 'Reading';
                if (message.status === 'recognizing text') {
                    const pct = Math.round((message.progress || 0) * 100);
                    this.setScanStatus(`${label}… ${pct}%`);
                } else if (message.status) {
                    this.setScanStatus(`${label}…`);
                }
            }
        });
        const params = {
            tessedit_pageseg_mode: String(psm),
            user_defined_dpi: '300'
        };
        if (whitelist) params.tessedit_char_whitelist = whitelist;
        await worker.setParameters(params);
        return worker;
    }

    async recognizeScanCanvas(worker, canvas) {
        const { data } = await worker.recognize(canvas);
        return (data.words || []).map((word) => ({
            text: String(word.text || '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim(),
            confidence: word.confidence || 0,
            x0: word.bbox.x0,
            y0: word.bbox.y0,
            x1: word.bbox.x1,
            y1: word.bbox.y1
        })).filter((word) => word.text);
    }

    offsetScanWords(words, origin, pad) {
        return (words || []).map((word) => ({
            ...word,
            x0: word.x0 - pad,
            x1: word.x1 - pad,
            y0: word.y0 - pad + origin,
            y1: word.y1 - pad + origin
        })).filter((word) => word.x1 > word.x0 + 1 && word.y1 > word.y0 + 1);
    }

    ownScanWords(words, start, end) {
        return words.filter((word) => {
            const cy = (word.y0 + word.y1) / 2;
            return cy >= start && cy < end;
        });
    }

    acceptScanChord(token) {
        if (!/^[A-Ga-g][#b]?/.test(token) || token.length > 12) return '';
        const parsed = MusicTheory.parseChordRoot(token);
        if (!parsed) return '';
        const quality = parsed.quality || '';
        if (quality && !/^(m|min|mi|maj|dim|aug|sus|add|M)?\d*(sus\d*|add\d*|b\d+|#\d+)*Y?$/i.test(quality)) return '';
        const rebuilt = `${parsed.root}${quality}`;
        return rebuilt.toLowerCase() === token.toLowerCase() ? rebuilt : '';
    }

    normalizeScanChord(text) {
        const cleaned = String(text || '')
            .replace(/\s+/g, '')
            .replace(/♯/g, '#')
            .replace(/♭/g, 'b')
            .replace(/[|]/g, '');
        const direct = this.acceptScanChord(cleaned);
        if (direct) return direct;
        const repaired = cleaned
            .replace(/^6(?=[b#mM]|$)/, 'G')
            .replace(/^8(?=[b#mM]|$)/, 'B');
        return repaired === cleaned ? '' : this.acceptScanChord(repaired);
    }

    isScanLyricWord(text) {
        const compact = String(text || '').replace(/\s/g, '');
        const letters = compact.replace(/[^\u0600-\u06FF]/g, '');
        return letters.length >= 1 && letters.length >= compact.length * 0.6;
    }

    buildScanChart(chordSource, lyricSource, mixed) {
        const chords = [];
        const lyrics = [];
        const source = mixed ? chordSource : lyricSource;
        source.forEach((word) => {
            if (mixed) {
                const chord = this.normalizeScanChord(word.text);
                if (chord && word.confidence >= 40) {
                    chords.push({ ...word, text: chord });
                    return;
                }
            }
            if (this.isScanLyricWord(word.text) && word.confidence >= 40) lyrics.push(word);
        });
        if (!mixed) {
            chordSource.forEach((word) => {
                const chord = this.normalizeScanChord(word.text);
                if (chord && word.confidence >= 35) chords.push({ ...word, text: chord });
            });
        }

        const lyricWords = this.keepScanLyricCluster(this.keepScanLyricHeights(lyrics));

        const lines = [];
        lyricWords
            .map((word) => ({ ...word, cy: (word.y0 + word.y1) / 2, h: Math.max(8, word.y1 - word.y0), chords: [] }))
            .sort((a, b) => a.cy - b.cy)
            .forEach((word) => {
                const line = lines.find((item) => Math.abs(item.cy - word.cy) < Math.max(item.h, word.h) * 0.65);
                if (!line) {
                    lines.push({ cy: word.cy, h: word.h, y0: word.y0, y1: word.y1, words: [word] });
                    return;
                }
                line.words.push(word);
                line.cy = line.words.reduce((sum, item) => sum + item.cy, 0) / line.words.length;
                line.h = Math.max(line.h, word.h);
                line.y0 = Math.min(line.y0, word.y0);
                line.y1 = Math.max(line.y1, word.y1);
            });

        lines.sort((a, b) => a.cy - b.cy);
        const spacings = [];
        for (let i = 1; i < lines.length; i += 1) {
            const gap = lines[i].cy - lines[i - 1].cy;
            if (gap > 0) spacings.push(gap);
        }
        spacings.sort((a, b) => a - b);
        const typical = spacings.length ? spacings[Math.floor(spacings.length / 2)] : 80;
        const maxGap = Math.max(typical * 1.05, (lines[0]?.h || 24) * 2.4);

        const orphans = [];
        chords.forEach((chord) => {
            const cy = (chord.y0 + chord.y1) / 2;
            const cx = (chord.x0 + chord.x1) / 2;
            let bestLine = null;
            let bestScore = Infinity;
            lines.forEach((line) => {
                if (line.cy < cy - line.h * 0.25) return;
                const gap = line.y0 - chord.y1;
                if (gap > maxGap || gap < -line.h) return;
                const score = gap < 0 ? Math.abs(gap) : gap;
                if (score < bestScore) {
                    bestScore = score;
                    bestLine = line;
                }
            });
            if (!bestLine) {
                orphans.push({ text: chord.text, x: cx, y: cy });
                return;
            }
            let bestWord = null;
            let bestDx = Infinity;
            bestLine.words.forEach((word) => {
                const dx = Math.abs(((word.x0 + word.x1) / 2) - cx);
                if (dx < bestDx) {
                    bestDx = dx;
                    bestWord = word;
                }
            });
            if (bestWord) bestWord.chords.push({ text: chord.text, x: cx });
        });

        const chart = lines.map((line) => ({
            y: line.cy,
            words: line.words
                .sort((a, b) => ((b.x0 + b.x1) / 2) - ((a.x0 + a.x1) / 2))
                .map((word) => ({
                    text: word.text,
                    chords: word.chords.sort((a, b) => a.x - b.x).map((chord) => chord.text)
                })),
            chords: []
        })).filter((line) => line.words.length);

        const rowTol = Math.max(12, typical * 0.35);
        const orphanRows = [];
        orphans.sort((a, b) => a.y - b.y);
        orphans.forEach((chord) => {
            const row = orphanRows.find((item) => Math.abs(item.y - chord.y) <= rowTol);
            if (!row) {
                orphanRows.push({ y: chord.y, chords: [chord] });
                return;
            }
            row.chords.push(chord);
            row.y = row.chords.reduce((sum, item) => sum + item.y, 0) / row.chords.length;
        });
        orphanRows.forEach((row) => {
            chart.push({
                y: row.y,
                words: [],
                chords: row.chords.sort((a, b) => b.x - a.x).map((chord) => chord.text)
            });
        });
        chart.sort((a, b) => a.y - b.y);
        return chart.map((line) => ({ words: line.words, chords: line.chords }));
    }

    keepScanLyricHeights(words) {
        if (!words.length) return words;
        const heights = words.map((word) => word.y1 - word.y0).sort((a, b) => a - b);
        const median = heights[Math.floor(heights.length / 2)] || 20;
        return words.filter((word) => {
            const height = word.y1 - word.y0;
            return height >= median * 0.35 && height <= median * 3.2;
        });
    }

    keepScanLyricCluster(words) {
        if (words.length < 4) return words;
        const xs = words.map((word) => (word.x0 + word.x1) / 2).sort((a, b) => a - b);
        const q1 = xs[Math.floor(xs.length * 0.25)];
        const q3 = xs[Math.floor(xs.length * 0.75)];
        const iqr = Math.max(24, q3 - q1);
        return words.filter((word) => {
            const x = (word.x0 + word.x1) / 2;
            return x >= q1 - iqr * 1.8 && x <= q3 + iqr * 1.8;
        });
    }

    renderScanChart() {
        const host = document.getElementById('scanChart');
        const label = document.getElementById('scanIntervalLabel');
        if (!host) return;
        const steps = this.scanSemitones || 0;
        if (label) {
            label.textContent = steps === 0 ? 'Original' : (steps > 0 ? `+${steps}` : `−${Math.abs(steps)}`);
        }
        host.replaceChildren();
        this.syncScanControls();
        (this.scanChart || []).forEach((line) => {
            const row = document.createElement('div');
            row.className = line.words.length ? 'scan-line' : 'scan-line scan-line-chords-only';
            if (!line.words.length) {
                line.chords.forEach((chord) => row.appendChild(this.scanChordElement(chord, steps)));
            } else {
                line.words.forEach((word) => {
                    const wordEl = document.createElement('span');
                    wordEl.className = 'scan-word';
                    if (word.chords.length) {
                        const chords = document.createElement('span');
                        chords.className = 'scan-chords';
                        word.chords.forEach((chord) => chords.appendChild(this.scanChordElement(chord, steps)));
                        wordEl.appendChild(chords);
                    }
                    wordEl.appendChild(document.createTextNode(word.text));
                    row.appendChild(wordEl);
                });
            }
            host.appendChild(row);
        });
    }

    scanChordElement(chord, steps) {
        const el = document.createElement('span');
        el.className = 'scan-chord';
        el.textContent = MusicTheory.transposeChordName(chord, steps);
        return el;
    }

    updateSyncBanner(detail) {
        const banner = document.getElementById('syncBanner');
        if (!banner) return;
        banner.classList.remove('error', 'ok');

        if (this.syncState === 'loading') {
            banner.textContent = 'Loading songs from GitHub…';
        } else if (this.syncState === 'saving') {
            banner.textContent = 'Saving songs to GitHub…';
        } else if (this.syncState === 'ok') {
            banner.classList.add('ok');
            banner.textContent = 'Songs are synced with GitHub. This list is the same on every device.';
        } else if (this.syncState === 'needs-token') {
            banner.textContent = 'Songs load from GitHub. Tap GitHub and add a token to save from this device.';
        } else if (this.syncState === 'offline') {
            banner.classList.add('error');
            banner.textContent = detail || 'Could not reach GitHub. Showing songs saved on this device.';
        } else {
            banner.classList.add('error');
            banner.textContent = detail || 'Could not sync with GitHub.';
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.app = new ChordAnnotatorApp();
    });
} else {
    window.app = new ChordAnnotatorApp();
}
