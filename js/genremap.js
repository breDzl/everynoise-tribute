/**
 * GenreMap - Canvas-based scatter plot of music genres
 *
 * Renders 5000+ genre labels on a pannable/zoomable canvas.
 * Uses the original Every Noise coordinate system:
 *   X: dense/atmospheric (left) -> spiky/bouncy (right)
 *   Y: mechanical/electric (top) -> organic/acoustic (bottom)
 */

class GenreMap {
    constructor(canvas, options = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.genres = [];
        this.onGenreClick = options.onGenreClick || null;
        this.onGenreHover = options.onGenreHover || null;
        this.onGenreLeave = options.onGenreLeave || null;

        // Coordinate system: map original coords to canvas space
        this.sourceRange = {
            x: { min: 0, max: 1500 },
            y: { min: 0, max: 20000 }
        };

        // View transform (pan + zoom)
        this.view = {
            x: 0,
            y: 0,
            scale: 1
        };

        // Interaction state
        this.isDragging = false;
        this.dragStart = { x: 0, y: 0 };
        this.lastMouse = { x: 0, y: 0 };
        this.hoveredGenre = null;
        this.searchTerm = '';
        this.matchedGenres = new Set();

        // Font settings
        this.baseFontSize = 13;
        this.fontFamily = '"Helvetica Neue", Helvetica, Arial, sans-serif';

        this._setupCanvas();
        this._bindEvents();
    }

    _setupCanvas() {
        const dpr = window.devicePixelRatio || 1;
        const rect = this.canvas.parentElement.getBoundingClientRect();
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.canvas.style.width = rect.width + 'px';
        this.canvas.style.height = rect.height + 'px';
        this.ctx.scale(dpr, dpr);
        this.displayWidth = rect.width;
        this.displayHeight = rect.height;
    }

    _bindEvents() {
        // Resize
        window.addEventListener('resize', () => {
            this._setupCanvas();
            this.render();
        });

        // Mouse events for pan & hover
        this.canvas.addEventListener('mousedown', (e) => this._onMouseDown(e));
        window.addEventListener('mousemove', (e) => this._onMouseMove(e));
        window.addEventListener('mouseup', (e) => this._onMouseUp(e));
        this.canvas.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
        this.canvas.addEventListener('click', (e) => this._onClick(e));

        // Touch events
        this.canvas.addEventListener('touchstart', (e) => this._onTouchStart(e), { passive: false });
        this.canvas.addEventListener('touchmove', (e) => this._onTouchMove(e), { passive: false });
        this.canvas.addEventListener('touchend', (e) => this._onTouchEnd(e));
    }

    /**
     * Load genre data and do initial fit
     */
    loadGenres(genres) {
        this.genres = genres;

        // Pre-compute mapped positions
        // Map X: 0-1500 -> 40..displayWidth-40
        // Map Y: 0-20000 -> 70..displayHeight*4 (tall map, scroll vertically)
        const padX = 60;
        const padY = 80;
        const mapWidth = Math.max(this.displayWidth * 2, 2400);
        const mapHeight = Math.max(this.displayHeight * 3, 3000);

        for (const g of this.genres) {
            g.mx = padX + (g.x / this.sourceRange.x.max) * (mapWidth - 2 * padX);
            g.my = padY + (g.y / this.sourceRange.y.max) * (mapHeight - 2 * padY);
        }

        this.mapWidth = mapWidth;
        this.mapHeight = mapHeight;

        // Initial view: fit horizontally, start near top
        this.view.scale = this.displayWidth / mapWidth;
        this.view.x = 0;
        this.view.y = 0;

        this.render();
    }

    /**
     * Convert map coordinates to screen coordinates
     */
    mapToScreen(mx, my) {
        return {
            x: mx * this.view.scale + this.view.x,
            y: my * this.view.scale + this.view.y
        };
    }

    /**
     * Convert screen coordinates to map coordinates
     */
    screenToMap(sx, sy) {
        return {
            x: (sx - this.view.x) / this.view.scale,
            y: (sy - this.view.y) / this.view.scale
        };
    }

    /**
     * Set search filter
     */
    setSearch(term) {
        this.searchTerm = term.toLowerCase().trim();
        this.matchedGenres.clear();

        if (this.searchTerm) {
            for (const g of this.genres) {
                if (g.name.toLowerCase().includes(this.searchTerm)) {
                    this.matchedGenres.add(g.name);
                }
            }
        }

        this.render();
    }

    /**
     * Main render loop
     */
    render() {
        const ctx = this.ctx;
        const w = this.displayWidth;
        const h = this.displayHeight;

        // Clear
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);

        // Determine which genres are visible
        const fontSize = this.baseFontSize * this.view.scale;
        const isSearching = this.searchTerm.length > 0;

        // Skip rendering labels that are too small to read
        const minReadableFontSize = 4;
        if (fontSize < minReadableFontSize) {
            // At very zoomed out levels, render dots instead
            this._renderDots(isSearching);
            return;
        }

        ctx.font = `${Math.max(fontSize, 6)}px ${this.fontFamily}`;
        ctx.textBaseline = 'middle';

        for (const g of this.genres) {
            const screen = this.mapToScreen(g.mx, g.my);

            // Frustum culling - skip genres outside viewport
            if (screen.x < -200 || screen.x > w + 50 ||
                screen.y < -20 || screen.y > h + 20) {
                continue;
            }

            // Determine color/opacity
            let alpha = 1.0;
            let color = g.color;

            if (isSearching) {
                if (this.matchedGenres.has(g.name)) {
                    alpha = 1.0;
                    color = '#fff';
                } else {
                    alpha = 0.1;
                }
            }

            if (this.hoveredGenre === g) {
                color = '#fff';
            }

            ctx.globalAlpha = alpha;
            ctx.fillStyle = color;
            ctx.fillText(g.name, screen.x, screen.y);
        }

        ctx.globalAlpha = 1.0;
    }

    /**
     * Render dots when zoomed too far out for text
     */
    _renderDots(isSearching) {
        const ctx = this.ctx;
        const w = this.displayWidth;
        const h = this.displayHeight;
        const dotSize = Math.max(1, this.view.scale * 3);

        for (const g of this.genres) {
            const screen = this.mapToScreen(g.mx, g.my);

            if (screen.x < -5 || screen.x > w + 5 ||
                screen.y < -5 || screen.y > h + 5) {
                continue;
            }

            let alpha = 0.7;
            let color = g.color;

            if (isSearching) {
                if (this.matchedGenres.has(g.name)) {
                    alpha = 1.0;
                    color = '#fff';
                    ctx.globalAlpha = alpha;
                    ctx.fillStyle = color;
                    ctx.fillRect(screen.x - dotSize, screen.y - dotSize, dotSize * 3, dotSize * 3);
                    continue;
                } else {
                    alpha = 0.08;
                }
            }

            ctx.globalAlpha = alpha;
            ctx.fillStyle = color;
            ctx.fillRect(screen.x, screen.y, dotSize, dotSize);
        }

        ctx.globalAlpha = 1.0;
    }

    /**
     * Find genre under cursor
     */
    _hitTest(screenX, screenY) {
        const ctx = this.ctx;
        const fontSize = this.baseFontSize * this.view.scale;
        ctx.font = `${Math.max(fontSize, 6)}px ${this.fontFamily}`;

        let closest = null;
        let closestDist = Infinity;

        for (const g of this.genres) {
            const screen = this.mapToScreen(g.mx, g.my);
            const textWidth = ctx.measureText(g.name).width;
            const textHeight = fontSize;

            // Check if point is within text bounding box
            if (screenX >= screen.x && screenX <= screen.x + textWidth &&
                screenY >= screen.y - textHeight / 2 && screenY <= screen.y + textHeight / 2) {
                const dist = Math.abs(screenX - screen.x) + Math.abs(screenY - screen.y);
                if (dist < closestDist) {
                    closest = g;
                    closestDist = dist;
                }
            }
        }

        return closest;
    }

    // === Event handlers ===

    _onMouseDown(e) {
        this.isDragging = true;
        this.dragStart = { x: e.clientX - this.view.x, y: e.clientY - this.view.y };
        this.dragMoved = false;
        this.canvas.parentElement.classList.add('dragging');
    }

    _onMouseMove(e) {
        this.lastMouse = { x: e.clientX, y: e.clientY };

        if (this.isDragging) {
            this.view.x = e.clientX - this.dragStart.x;
            this.view.y = e.clientY - this.dragStart.y;
            this.dragMoved = true;
            this.render();
            return;
        }

        // Hover detection
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const genre = this._hitTest(x, y);

        if (genre !== this.hoveredGenre) {
            this.hoveredGenre = genre;
            this.canvas.style.cursor = genre ? 'pointer' : 'grab';
            this.render();

            if (genre && this.onGenreHover) {
                this.onGenreHover(genre, e.clientX, e.clientY);
            } else if (!genre && this.onGenreLeave) {
                this.onGenreLeave();
            }
        }
    }

    _onMouseUp(e) {
        this.isDragging = false;
        this.canvas.parentElement.classList.remove('dragging');
    }

    _onClick(e) {
        if (this.dragMoved) return;

        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const genre = this._hitTest(x, y);

        if (genre && this.onGenreClick) {
            this.onGenreClick(genre);
        }
    }

    _onWheel(e) {
        e.preventDefault();

        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        // Zoom toward/away from cursor
        const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
        const newScale = Math.max(0.1, Math.min(8, this.view.scale * zoomFactor));

        // Adjust pan so zoom is centered on cursor
        const scaleRatio = newScale / this.view.scale;
        this.view.x = mouseX - (mouseX - this.view.x) * scaleRatio;
        this.view.y = mouseY - (mouseY - this.view.y) * scaleRatio;
        this.view.scale = newScale;

        this.render();
    }

    _onTouchStart(e) {
        if (e.touches.length === 1) {
            e.preventDefault();
            const t = e.touches[0];
            this.isDragging = true;
            this.dragStart = { x: t.clientX - this.view.x, y: t.clientY - this.view.y };
            this.dragMoved = false;
        } else if (e.touches.length === 2) {
            e.preventDefault();
            this._pinchStart = this._getPinchData(e);
        }
    }

    _onTouchMove(e) {
        if (e.touches.length === 1 && this.isDragging) {
            e.preventDefault();
            const t = e.touches[0];
            this.view.x = t.clientX - this.dragStart.x;
            this.view.y = t.clientY - this.dragStart.y;
            this.dragMoved = true;
            this.render();
        } else if (e.touches.length === 2 && this._pinchStart) {
            e.preventDefault();
            const pinch = this._getPinchData(e);
            const scaleRatio = pinch.dist / this._pinchStart.dist;
            const newScale = Math.max(0.1, Math.min(8, this._pinchStart.scale * scaleRatio));

            const ratio = newScale / this.view.scale;
            this.view.x = pinch.cx - (pinch.cx - this.view.x) * ratio;
            this.view.y = pinch.cy - (pinch.cy - this.view.y) * ratio;
            this.view.scale = newScale;

            this.render();
        }
    }

    _onTouchEnd(e) {
        if (e.touches.length === 0) {
            if (!this.dragMoved && this.isDragging) {
                // Tap - treat as click
                const rect = this.canvas.getBoundingClientRect();
                const x = this.lastMouse.x - rect.left;
                const y = this.lastMouse.y - rect.top;
                const genre = this._hitTest(x, y);
                if (genre && this.onGenreClick) {
                    this.onGenreClick(genre);
                }
            }
            this.isDragging = false;
            this._pinchStart = null;
        }
    }

    _getPinchData(e) {
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        return {
            cx: (t1.clientX + t2.clientX) / 2,
            cy: (t1.clientY + t2.clientY) / 2,
            dist: Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY),
            scale: this.view.scale
        };
    }

    /**
     * Zoom to a specific genre
     */
    zoomToGenre(genre) {
        const targetScale = 2.0;
        const screen = {
            x: this.displayWidth / 2 - genre.mx * targetScale,
            y: this.displayHeight / 2 - genre.my * targetScale
        };

        this.view.scale = targetScale;
        this.view.x = screen.x;
        this.view.y = screen.y;
        this.render();
    }
}
