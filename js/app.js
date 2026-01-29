/**
 * App - Main entry point
 * Loads genre data, wires up the map and detail panel
 */

(async function () {
    const canvas = document.getElementById('genre-canvas');
    const tooltip = document.getElementById('tooltip');
    const searchInput = document.getElementById('search');
    const genreCountEl = document.getElementById('genre-count');

    // Initialize the detail panel
    const detail = new GenreDetail({
        onRelatedClick: (genre) => {
            detail.open(genre);
        }
    });

    // Initialize the map
    const map = new GenreMap(canvas, {
        onGenreClick: (genre) => {
            detail.open(genre);
        },
        onGenreHover: (genre, x, y) => {
            tooltip.classList.remove('hidden');
            tooltip.textContent = genre.name;
            tooltip.style.left = (x + 14) + 'px';
            tooltip.style.top = (y - 10) + 'px';
        },
        onGenreLeave: () => {
            tooltip.classList.add('hidden');
        }
    });

    // Load genre data
    try {
        const response = await fetch('data/genres.json');
        const genres = await response.json();

        genreCountEl.textContent = genres.length.toLocaleString();
        map.loadGenres(genres);
        detail.setGenres(genres);

        console.log(`Loaded ${genres.length} genres`);
    } catch (err) {
        console.error('Failed to load genre data:', err);
    }

    // Search
    let searchTimeout;
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            map.setSearch(e.target.value);
        }, 150);
    });

    // Keyboard shortcut: / to focus search
    document.addEventListener('keydown', (e) => {
        if (e.key === '/' && document.activeElement !== searchInput) {
            e.preventDefault();
            searchInput.focus();
        }
        if (e.key === 'Escape') {
            if (!detail.panel.classList.contains('hidden')) {
                detail.close();
            } else {
                searchInput.value = '';
                map.setSearch('');
                searchInput.blur();
            }
        }
    });
})();
