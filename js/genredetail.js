/**
 * GenreDetail - Handles genre detail panel with artist data
 *
 * Data sources:
 *  - MusicBrainz API for artist lookups by genre tag
 *  - Finds related genres by proximity in the map
 */

class GenreDetail {
    constructor(options = {}) {
        this.panel = document.getElementById('genre-panel');
        this.titleEl = document.getElementById('panel-title');
        this.descriptionEl = document.getElementById('panel-description');
        this.relatedListEl = document.getElementById('related-list');
        this.artistListEl = document.getElementById('artist-list');
        this.artistLoadingEl = document.getElementById('artist-loading');
        this.backBtn = document.getElementById('panel-back');

        this.allGenres = [];
        this.onRelatedClick = options.onRelatedClick || null;

        this.backBtn.addEventListener('click', () => this.close());

        // Cache for API results
        this._artistCache = {};
    }

    setGenres(genres) {
        this.allGenres = genres;
    }

    /**
     * Open the detail panel for a genre
     */
    open(genre) {
        this.panel.classList.remove('hidden');
        this.titleEl.textContent = genre.name;
        this.titleEl.style.color = genre.color;
        this.descriptionEl.textContent = '';

        // Find related genres (closest by position)
        this._showRelatedGenres(genre);

        // Fetch artists from MusicBrainz
        this._fetchArtists(genre.name);
    }

    close() {
        this.panel.classList.add('hidden');
    }

    /**
     * Find and display genres closest in the map
     */
    _showRelatedGenres(genre) {
        const distances = this.allGenres
            .filter(g => g.name !== genre.name)
            .map(g => ({
                genre: g,
                dist: Math.hypot(g.x - genre.x, g.y - genre.y)
            }))
            .sort((a, b) => a.dist - b.dist)
            .slice(0, 20);

        this.relatedListEl.innerHTML = '';
        for (const { genre: g } of distances) {
            const tag = document.createElement('span');
            tag.className = 'related-tag';
            tag.textContent = g.name;
            tag.style.borderColor = g.color + '66';
            tag.style.color = g.color;
            tag.addEventListener('click', () => {
                if (this.onRelatedClick) {
                    this.onRelatedClick(g);
                } else {
                    this.open(g);
                }
            });
            this.relatedListEl.appendChild(tag);
        }
    }

    /**
     * Fetch artists from MusicBrainz tagged with this genre
     */
    async _fetchArtists(genreName) {
        this.artistListEl.innerHTML = '';
        this.artistLoadingEl.classList.remove('hidden');

        // Normalize genre name for MusicBrainz search
        const searchTag = genreName.toLowerCase().trim();

        // Check cache
        if (this._artistCache[searchTag]) {
            this._displayArtists(this._artistCache[searchTag]);
            return;
        }

        try {
            // Search MusicBrainz for artists tagged with this genre
            const query = encodeURIComponent(`tag:"${searchTag}"`);
            const url = `https://musicbrainz.org/ws/2/artist?query=${query}&fmt=json&limit=50`;

            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'EveryNoiseTribute/1.0 (https://github.com)'
                }
            });

            if (!response.ok) {
                throw new Error(`MusicBrainz API error: ${response.status}`);
            }

            const data = await response.json();
            const artists = (data.artists || [])
                .filter(a => a.score > 50)
                .slice(0, 30)
                .map(a => ({
                    name: a.name,
                    mbid: a.id,
                    country: a.country || '',
                    type: a.type || '',
                    disambiguation: a.disambiguation || '',
                    tags: (a.tags || []).map(t => t.name)
                }));

            this._artistCache[searchTag] = artists;
            this._displayArtists(artists);
        } catch (err) {
            console.error('Failed to fetch artists:', err);
            this.artistLoadingEl.textContent = 'Could not load artists. MusicBrainz may be rate-limiting requests.';
        }
    }

    /**
     * Render artist cards
     */
    _displayArtists(artists) {
        this.artistLoadingEl.classList.add('hidden');
        this.artistListEl.innerHTML = '';

        if (artists.length === 0) {
            this.artistListEl.innerHTML = '<p style="color:#666;font-size:13px;">No artists found for this genre in MusicBrainz.</p>';
            return;
        }

        for (const artist of artists) {
            const card = document.createElement('div');
            card.className = 'artist-card';

            // Use a placeholder icon (no image from MB API directly)
            const icon = document.createElement('div');
            icon.style.cssText = 'width:40px;height:40px;border-radius:50%;background:#222;display:flex;align-items:center;justify-content:center;color:#666;font-size:18px;flex-shrink:0;';
            icon.textContent = artist.name.charAt(0).toUpperCase();

            const info = document.createElement('div');
            info.className = 'artist-name';

            const link = document.createElement('a');
            link.href = `https://musicbrainz.org/artist/${artist.mbid}`;
            link.target = '_blank';
            link.textContent = artist.name;
            info.appendChild(link);

            if (artist.disambiguation) {
                const disambig = document.createElement('div');
                disambig.style.cssText = 'font-size:11px;color:#666;';
                disambig.textContent = artist.disambiguation;
                info.appendChild(disambig);
            }

            if (artist.country) {
                const country = document.createElement('div');
                country.style.cssText = 'font-size:11px;color:#555;';
                country.textContent = artist.country;
                info.appendChild(country);
            }

            card.appendChild(icon);
            card.appendChild(info);
            this.artistListEl.appendChild(card);
        }
    }
}
