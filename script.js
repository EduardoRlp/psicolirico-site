// Conteúdo local para a demonstração. Quando o banco for configurado, o catálogo virá de lá.
const sampleArtists = [
  {
    id: 'roleplay', name: 'Roleplay', genre: 'Rap independente', initial: 'R',
    color: 'linear-gradient(145deg, #8e4d2c, #3b2526)',
    bio: 'Artista independente com raízes no rap.',
    releases: [
      {
        id: 'fique-meio-acordado', title: 'Fique Meio Acordado', type: 'single',
        color: 'linear-gradient(145deg, #9b5a23, #38251e)', image: 'assets/fique-meio-acordado.png',
        tracks: [{
          id: 'fique-meio-acordado-track', title: 'Fique Meio Acordado', track_number: 1,
          lyrics: `[Verse 1]
I remember when we were just two kids
I used to love you when I was six
Now I'm twenty and still want your lips
Hey!...
Do you remember?
We were in the same class
Damn...
You became awesome
I'm here I am...
Burning some grass
Haha...
Now skip it!

[Chorus]
Maybe it was just a dream
I kinda like you
Wasn't so bad how it seems
I kinda like you
Please, say you like me too

[Verse 2]
Now we were ten
Still innocent
Gimme a hug and I lost my mind
I get it when you sing a heart in my hand
But you didn't get my sign
Gave lights to start my band
I was solo
Didn't get it?
Covered with sand
Feeling dumb while kissing your photo
Haha...
Now skip it

[Chorus]
Maybe it was just a dream
I kinda like you
Wasn't so bad how it seems
I kinda like you
Please, say you like me too

[Verse 3]
Fuck it!
You're just my imagination
You're real
But don't even notice me
Pain in the ass, huh?
Nowadays I'm happy
Could be happier with you
Better than us?
I don't know
Now...
Want a ticket for my show?
No?
Gimme a hug, so
I don't want to sleep alone
No more
I'm forever here for you
Haha
Sad, huh?
I don't give a fuck

[Chorus]
Maybe it was just a dream
I kinda like you
Wasn't so lucky
I kinda like you
You don't?
Huh, I don't give a fuck!`
        }]
      }
    ]
  }
];

const palette = [
  'linear-gradient(145deg, #8e4d2c, #3b2526)',
  'linear-gradient(145deg, #79538e, #30233c)',
  'linear-gradient(145deg, #518d83, #21494a)',
  'linear-gradient(145deg, #bd6e80, #5d426c)'
];
const appConfig = window.APP_CONFIG || {};
const hasSupabaseConfig = Boolean(appConfig.supabaseUrl && appConfig.supabasePublishableKey);
const isWebAddress = window.location.protocol === 'http:' || window.location.protocol === 'https:';
const supabaseClient = window.supabase && hasSupabaseConfig && isWebAddress
  ? window.supabase.createClient(appConfig.supabaseUrl, appConfig.supabasePublishableKey)
  : null;

let artists = sampleArtists;
let activeFilter = 'todos';
let favoriteTrackIds = loadFavoriteTrackIds();
let currentUser = null;
let currentUserIsEditor = false;
let currentUserCanDeleteArtists = false;
let currentUserCanDeleteLyrics = false;
let currentArtistId = null;
let editingArtistPostId = null;
let artistFeedRequest = 0;
let previewFileReference = null;
let previewImageUrl = '';
let actionToastTimer = null;
let actionToastTransitionTimer = null;

const artistGrid = document.querySelector('#artist-grid');
const releaseGrid = document.querySelector('#release-grid');
const searchInput = document.querySelector('#search');
const emptyState = document.querySelector('#empty-state');
const songSearchSection = document.querySelector('#song-search-section');
const songSearchResults = document.querySelector('#song-search-results');
const detailDialog = document.querySelector('#detail-dialog');
const authDialog = document.querySelector('#auth-dialog');
const manageDialog = document.querySelector('#manage-dialog');
const postLyricsDialog = document.querySelector('#post-lyrics-dialog');
const detailContent = document.querySelector('#detail-content');
const artistPage = document.querySelector('#artist-page');

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function allReleases() {
  return artists.flatMap((artist) => artist.releases.map((release) => ({ ...release, artist })));
}

function loadFavoriteTrackIds() {
  try { return new Set(JSON.parse(localStorage.getItem('psicolirico:favorites') || '[]')); }
  catch { return new Set(); }
}

function formatReleaseDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('pt-BR');
}

function showMessage(targetId, message, isError = false) {
  const target = document.getElementById(targetId);
  target.textContent = message;
  target.classList.toggle('is-error', isError);
}

function hideActionToast() {
  const toast = document.querySelector('#action-toast');
  clearTimeout(actionToastTimer);
  toast.classList.remove('is-visible');
  clearTimeout(actionToastTransitionTimer);
  actionToastTransitionTimer = setTimeout(() => {
    if (!toast.classList.contains('is-visible')) toast.hidden = true;
  }, 220);
}

function showActionToast(title, message, kind = 'success') {
  const toast = document.querySelector('#action-toast');
  clearTimeout(actionToastTimer);
  clearTimeout(actionToastTransitionTimer);
  document.querySelector('#action-toast-title').textContent = title;
  document.querySelector('#action-toast-message').textContent = message;
  toast.dataset.kind = kind;
  toast.hidden = false;
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  actionToastTimer = setTimeout(hideActionToast, 5000);
}

function normalizeSearch(value = '') {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function matchingTracks(query) {
  if (!query) return [];
  const normalizedQuery = normalizeSearch(query);
  return allReleases().flatMap((release) => release.tracks.map((track, trackIndex) => {
    const lyricLines = String(track.lyrics || '').split(/\r?\n/);
    const text = [track.title, track.credits, track.details, ...lyricLines].filter(Boolean).join(' ');
    if (!normalizeSearch(text).includes(normalizedQuery)) return null;
    const matchingLine = lyricLines.find((line) => normalizeSearch(line).includes(normalizedQuery));
    const snippet = matchingLine || lyricLines.find((line) => line.trim()) || 'Abrir para ler a letra completa.';
    return { release, track, trackIndex, snippet: snippet.length > 150 ? `${snippet.slice(0, 147)}…` : snippet };
  }).filter(Boolean));
}

function drawSongSearchResults(query = '') {
  const section = document.querySelector('#song-search-section');
  if (!query) {
    section.hidden = true;
    songSearchResults.innerHTML = '';
    return 0;
  }
  const matching = matchingTracks(query);
  section.hidden = false;
  document.querySelector('#search-results-count').textContent = `${matching.length} ${matching.length === 1 ? 'MÚSICA' : 'MÚSICAS'}`;
  songSearchResults.innerHTML = matching.map(({ release, track, trackIndex, snippet }) => `
    <button class="search-result" type="button" data-search-track="${escapeHtml(release.id)}" data-search-track-index="${trackIndex}">
      <span class="search-result-cover" style="background:${release.color}">${release.image ? `<img src="${escapeHtml(release.image)}" alt="">` : '♪'}</span>
      <span class="search-result-copy"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(release.artist.name)} · ${escapeHtml(release.title)}</span><span class="search-result-snippet">${escapeHtml(snippet)}</span></span>
      <span class="search-result-arrow" aria-hidden="true">↗</span>
    </button>`).join('');
  document.querySelector('#song-search-empty').hidden = matching.length > 0;
  return matching.length;
}

function drawArtists(query = '') {
  const normalizedQuery = normalizeSearch(query);
  const matching = artists.filter((artist) => normalizeSearch(`${artist.name} ${artist.genre}`).includes(normalizedQuery));
  document.querySelector('#artist-count').textContent = `${matching.length} ${matching.length === 1 ? 'PERFIL' : 'PERFIS'}`;
  artistGrid.innerHTML = matching.map((artist) => `
    <button class="artist-card" data-artist="${escapeHtml(artist.id)}" aria-label="Abrir perfil de ${escapeHtml(artist.name)}">
      <span class="artist-art" style="background:${artist.color}">${artist.image ? `<img class="cover-photo" src="${escapeHtml(artist.image)}" alt="Perfil de ${escapeHtml(artist.name)}">` : `<span>${escapeHtml(artist.initial)}</span>`}</span>
      <span class="artist-name">${escapeHtml(artist.name)}</span>
      <span class="artist-meta">${escapeHtml(artist.genre)} · ${artist.releases.length} ${artist.releases.length === 1 ? 'lançamento' : 'lançamentos'}</span>
    </button>`).join('');
}

function drawReleases(query = '') {
  const normalizedQuery = normalizeSearch(query);
  const matching = allReleases().filter((release) => {
    const matchesType = activeFilter === 'todos' || release.type === activeFilter;
    const matchesSearch = normalizeSearch(`${release.title} ${release.artist.name} ${release.artist.genre}`).includes(normalizedQuery);
    return matchesType && matchesSearch;
  });
  releaseGrid.innerHTML = matching.map(releaseCardMarkup).join('');
  emptyState.hidden = matching.length > 0 || matchingTracks(query).length > 0;
}

function drawRecentReleases(query = '') {
  const section = document.querySelector('#recentes');
  const grid = document.querySelector('#recent-release-grid');
  const releases = allReleases().slice().sort((a, b) => {
    const dateA = Date.parse(a.releaseDate || a.createdAt || (a.year ? `${a.year}-12-31` : '')) || 0;
    const dateB = Date.parse(b.releaseDate || b.createdAt || (b.year ? `${b.year}-12-31` : '')) || 0;
    return dateB - dateA;
  }).slice(0, 4);
  section.hidden = Boolean(query);
  grid.innerHTML = releases.map(releaseCardMarkup).join('');
  document.querySelector('#recent-release-empty').hidden = releases.length > 0;
}

function drawFavorites() {
  const favorites = allReleases().flatMap((release) => release.tracks
    .filter((track) => favoriteTrackIds.has(track.id))
    .map((track) => ({ release, track })));
  document.querySelector('#favorites-grid').innerHTML = favorites.map(({ release, track }) => `
    <button class="favorite-card" type="button" data-favorite-lyrics="${escapeHtml(track.id)}">
      <span class="favorite-card-cover" style="background:${release.color}">${release.image ? `<img src="${escapeHtml(release.image)}" alt="">` : '♪'}</span>
      <span class="favorite-card-copy"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(release.artist.name)} · ${escapeHtml(release.title)}</span></span>
      <span class="favorite-card-heart" aria-hidden="true">♥</span>
    </button>`).join('');
  document.querySelector('#favorites-empty').hidden = favorites.length > 0;
}

function toggleFavorite(trackId) {
  const release = allReleases().find((item) => item.tracks.some((track) => track.id === trackId));
  const trackIndex = release?.tracks.findIndex((track) => track.id === trackId) ?? -1;
  if (!release || trackIndex < 0) return;
  const wasFavorite = favoriteTrackIds.has(trackId);
  if (wasFavorite) favoriteTrackIds.delete(trackId);
  else favoriteTrackIds.add(trackId);
  localStorage.setItem('psicolirico:favorites', JSON.stringify([...favoriteTrackIds]));
  drawFavorites();
  showLyrics(release.id, trackIndex, false);
  showActionToast(wasFavorite ? 'Removida das favoritas' : 'Salva nas favoritas', wasFavorite ? 'A música saiu da sua lista.' : 'Você encontra essa música em “Suas favoritas”.');
}

function releaseCardMarkup(release) {
  const releaseDate = formatReleaseDate(release.releaseDate) || release.year;
  return `
    <article class="release-card" data-release="${escapeHtml(release.id)}" tabindex="0" role="button" aria-label="Abrir ${escapeHtml(release.title)}">
      <div class="cover-art" style="background:${release.color}">${release.image ? `<img class="cover-photo" src="${escapeHtml(release.image)}" alt="Capa de ${escapeHtml(release.title)}">` : `<span class="cover-symbol">${escapeHtml(release.artist.initial)}</span><span class="cover-label">${escapeHtml(release.artist.name)}</span>`}</div>
      <h3 class="release-title">${escapeHtml(release.title)}</h3>
      <div class="release-subtitle">${escapeHtml(release.artist.name)}${releaseDate ? ` · ${escapeHtml(releaseDate)}` : ''}</div>
      <span class="type-tag">${release.type === 'album' ? 'Álbum' : 'Single'}</span>
    </article>`;
}

function refresh() {
  const query = searchInput.value.trim();
  drawSongSearchResults(query);
  drawArtists(query);
  drawReleases(query);
  drawRecentReleases(query);
  drawFavorites();
}

function openDialog(dialog) {
  if (!dialog.open) dialog.showModal();
}

function showArtist(artistId, updateAddress = true) {
  const artist = artists.find((item) => item.id === artistId);
  if (!artist) return;
  const albums = artist.releases.filter((release) => release.type === 'album');
  const singles = artist.releases.filter((release) => release.type !== 'album');
  const profileImage = artist.image
    ? `<img class="cover-photo" src="${escapeHtml(artist.image)}" alt="Foto de ${escapeHtml(artist.name)}">`
    : `<span>${escapeHtml(artist.initial)}</span>`;
  const releasesSection = (title, items) => items.length ? `
    <section class="artist-discography-section">
      <div class="artist-discography-heading"><h3>${title}</h3><span>${items.length} ${items.length === 1 ? 'lançamento' : 'lançamentos'}</span></div>
      <div class="release-grid artist-release-grid">${items.map((release) => releaseCardMarkup({ ...release, artist })).join('')}</div>
    </section>` : '';
  artistPage.innerHTML = `
    <button class="artist-back" type="button" data-home>← Voltar ao início</button>
    <header class="artist-profile-hero" style="--artist-color:${artist.color}">
      <div class="artist-profile-image">${profileImage}</div>
      <div class="artist-profile-copy"><p class="eyebrow">PERFIL DO ARTISTA</p><p class="artist-profile-type">Artista independente</p><h1>${escapeHtml(artist.name)}</h1><p class="artist-profile-genre">${escapeHtml(artist.genre)}</p><p class="artist-profile-bio">${escapeHtml(artist.bio)}</p></div>
      <span class="artist-profile-orbit" aria-hidden="true"></span>
    </header>
    <section class="artist-feed">
      <div class="artist-feed-heading"><div><p class="eyebrow">NOVIDADES E BASTIDORES</p><h2>Feed do artista</h2></div><button class="button button-light feed-new-button" type="button" data-new-feed-post ${currentUserIsEditor && currentArtistId === artist.id ? '' : 'hidden'}>＋ Novo post</button></div>
      <form class="artist-post-form" id="artist-post-form" data-feed-post-form hidden>
        <label>Título<input name="title" maxlength="100" placeholder="Ex.: Novo single chegando" required></label>
        <label>Mensagem<textarea name="body" rows="4" maxlength="3000" placeholder="Conte a novidade para quem acompanha o artista" required></textarea></label>
        <div class="feed-form-actions"><button class="button button-light" type="submit">Publicar post</button><button class="feed-cancel" type="button" data-cancel-feed-post>Cancelar</button></div>
      </form>
      <div class="artist-feed-list" id="artist-feed-list"><p class="artist-empty">Carregando novidades…</p></div>
    </section>
    <div class="artist-discography"><div class="artist-discography-heading artist-discography-title"><div><p class="eyebrow">LANÇAMENTOS</p><h2>Discografia</h2></div></div>
      ${releasesSection('Álbuns', albums)}${releasesSection('Singles', singles)}
      ${artist.releases.length ? '' : '<p class="artist-empty">Este artista ainda não tem lançamentos cadastrados.</p>'}
    </div>`;
  loadArtistFeed(artist.id);
  artistPage.hidden = false;
  artistPage.dataset.artistId = artist.id;
  document.body.classList.add('artist-view');
  artistPage.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (updateAddress) {
    const artistHash = `#artista/${encodeURIComponent(artist.id)}`;
    if (window.location.hash !== artistHash) window.location.hash = artistHash;
  }
}

function artistPostDate(value) {
  if (!value) return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(new Date(value));
}

async function loadArtistFeed(artistId) {
  const requestId = ++artistFeedRequest;
  const list = artistPage.querySelector('#artist-feed-list');
  if (!list) return;
  if (!supabaseClient) {
    list.innerHTML = '<p class="artist-empty">As novidades deste artista aparecerão aqui.</p>';
    return;
  }
  const { data, error } = await supabaseClient.from('artist_posts').select('*').eq('artist_id', artistId).order('created_at', { ascending: false });
  if (requestId !== artistFeedRequest || !artistPage.querySelector('#artist-feed-list')) return;
  if (error) {
    list.innerHTML = '<p class="artist-empty">O feed ficará disponível depois que a atualização do banco for aplicada.</p>';
    return;
  }
  const artist = artists.find((item) => item.id === artistId);
  const postItems = data.map((post) => ({ kind: 'post', date: post.created_at, post }));
  const lyricItems = (artist?.releases || []).flatMap((release) => release.tracks.map((track, trackIndex) => ({
    kind: 'lyric', date: track.createdAt || release.releaseDate || release.createdAt, release, track, trackIndex
  })));
  const items = [...postItems, ...lyricItems].sort((a, b) => (Date.parse(b.date || '') || 0) - (Date.parse(a.date || '') || 0)).slice(0, 8);
  if (!items.length) {
    list.innerHTML = '<p class="artist-empty">Ainda não há novidades por aqui.</p>';
    return;
  }
  list.innerHTML = items.map((item) => {
    if (item.kind === 'lyric') {
      const { release, track, trackIndex } = item;
      const snippet = String(track.lyrics || '').split(/\r?\n/).find((line) => line.trim()) || 'Leia a letra completa.';
      return `<button class="artist-feed-lyric" type="button" data-search-track="${escapeHtml(release.id)}" data-search-track-index="${trackIndex}">
        <span class="artist-feed-lyric-cover" style="background:${release.color}">${release.image ? `<img src="${escapeHtml(release.image)}" alt="">` : '♪'}</span>
        <span class="artist-feed-lyric-copy"><span class="feed-kind">LETRA PUBLICADA · ${escapeHtml(artistPostDate(release.releaseDate || release.createdAt))}</span><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(release.title)} · ${escapeHtml(snippet.length > 120 ? `${snippet.slice(0, 117)}…` : snippet)}</span></span>
        <span class="search-result-arrow" aria-hidden="true">↗</span>
      </button>`;
    }
    const { post } = item;
    const canEdit = Boolean(currentUserIsEditor && currentArtistId === artistId && currentUser?.id === post.author_id);
    const editing = editingArtistPostId === post.id && canEdit;
    if (editing) return `
      <form class="feed-post feed-post-edit" data-feed-post-form data-post-id="${escapeHtml(post.id)}">
        <label>Título<input name="title" maxlength="100" value="${escapeHtml(post.title)}" required></label>
        <label>Mensagem<textarea name="body" rows="4" maxlength="3000" required>${escapeHtml(post.body)}</textarea></label>
        <div class="feed-form-actions"><button class="button button-light" type="submit">Salvar alterações</button><button class="feed-cancel" type="button" data-cancel-feed-edit>Cancelar</button></div>
      </form>`;
    return `
      <article class="feed-post">
        <div class="feed-post-top"><time>${escapeHtml(artistPostDate(post.created_at))}</time>${canEdit ? `<div class="feed-post-actions"><button type="button" data-edit-feed-post="${escapeHtml(post.id)}">Editar</button><button type="button" class="feed-post-delete" data-delete-feed-post="${escapeHtml(post.id)}">Excluir</button></div>` : ''}</div>
        <h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.body)}</p>
      </article>`;
  }).join('');
}

async function saveArtistPost(event) {
  event.preventDefault();
  const form = event.target.closest('[data-feed-post-form]');
  const artist = artists.find((item) => item.id === artistPage.dataset.artistId);
  if (!form || !artist || !currentUserIsEditor || currentArtistId !== artist.id) return;
  const title = form.elements.title.value.trim();
  const body = form.elements.body.value.trim();
  if (!title || !body) return;
  const postId = form.dataset.postId;
  const request = postId
    ? supabaseClient.from('artist_posts').update({ title, body }).eq('id', postId).eq('author_id', currentUser.id)
    : supabaseClient.from('artist_posts').insert({ artist_id: artist.id, title, body, author_id: currentUser.id });
  const { error } = await request;
  if (error) {
    showActionToast('Não foi possível salvar', 'Confira se a atualização do banco foi aplicada e tente novamente.', 'error');
    return;
  }
  editingArtistPostId = null;
  await loadArtistFeed(artist.id);
  showActionToast(postId ? 'Post atualizado' : 'Post publicado', `A novidade já está no perfil de ${artist.name}.`);
}

async function deleteArtistPost(postId) {
  const artist = artists.find((item) => item.id === artistPage.dataset.artistId);
  if (!artist || !currentUserIsEditor || currentArtistId !== artist.id || !currentUser) return;
  if (!window.confirm('Excluir este post do feed? Esta ação não pode ser desfeita.')) return;
  const { error } = await supabaseClient.from('artist_posts').delete().eq('id', postId).eq('author_id', currentUser.id);
  if (error) {
    showActionToast('Não foi possível excluir', 'Confira sua conexão e tente novamente.', 'error');
    return;
  }
  editingArtistPostId = null;
  await loadArtistFeed(artist.id);
  showActionToast('Post excluído', 'A publicação saiu do feed do artista.');
}

function showHomePage() {
  artistPage.hidden = true;
  document.body.classList.remove('artist-view');
}

function syncPageWithAddress() {
  const trackMatch = window.location.hash.match(/^#letra\/(.+)$/);
  if (trackMatch) {
    const trackId = decodeURIComponent(trackMatch[1]);
    const release = allReleases().find((item) => item.tracks.some((track) => track.id === trackId));
    const trackIndex = release?.tracks.findIndex((track) => track.id === trackId) ?? -1;
    if (release && trackIndex >= 0) {
      showLyrics(release.id, trackIndex, false);
      return;
    }
  }
  if (detailDialog.open) detailDialog.close();
  const match = window.location.hash.match(/^#artista\/(.+)$/);
  if (match) {
    showArtist(decodeURIComponent(match[1]), false);
  } else {
    showHomePage();
  }
}

function showRelease(releaseId) {
  const release = allReleases().find((item) => item.id === releaseId);
  if (!release) return;
  const releaseDate = formatReleaseDate(release.releaseDate) || release.year;
  detailContent.innerHTML = `
    <div class="detail-head" style="background:${release.color}">
      <div class="detail-cover">${release.image ? `<img class="cover-photo" src="${escapeHtml(release.image)}" alt="Capa de ${escapeHtml(release.title)}">` : escapeHtml(release.artist.initial)}</div>
      <div><p class="eyebrow">${release.type === 'album' ? 'ÁLBUM' : 'SINGLE'}${releaseDate ? ` · ${escapeHtml(releaseDate)}` : ''}</p><h2 class="detail-title">${escapeHtml(release.title)}</h2><p class="detail-subtitle">${escapeHtml(release.artist.name)}</p></div>
    </div>
    <div class="detail-body"><h3 class="detail-section-title">Faixas e letras</h3>
      <ul class="track-list">${release.tracks.map((track, index) => `<li class="track-row" data-lyrics="${index}" data-release="${escapeHtml(release.id)}"><span class="track-number">${String(index + 1).padStart(2, '0')}</span><strong>${escapeHtml(track.title)}</strong><span>Ler letra ↗</span></li>`).join('')}</ul>
    </div>`;
  openDialog(detailDialog);
}

function showLyrics(releaseId, trackIndex, updateAddress = true) {
  const release = allReleases().find((item) => item.id === releaseId);
  const track = release?.tracks[trackIndex];
  if (!release || !track) return;
  const trackInfo = [
    track.credits ? `<section class="track-info"><h3>Créditos</h3><p>${escapeHtml(track.credits)}</p></section>` : '',
    track.details ? `<section class="track-info"><h3>Sobre a música</h3><p>${escapeHtml(track.details)}</p></section>` : ''
  ].join('');
  detailContent.innerHTML = `
    <div class="detail-head" style="background:${release.color}">
      <div class="detail-cover">${release.image ? `<img class="cover-photo" src="${escapeHtml(release.image)}" alt="Capa de ${escapeHtml(release.title)}">` : '♪'}</div>
      <div><p class="eyebrow">${escapeHtml(release.artist.name)} · ${escapeHtml(release.title)}</p><h2 class="detail-title">${escapeHtml(track.title)}</h2><p class="detail-subtitle">Letra</p></div>
    </div>
    <div class="detail-body"><div class="lyrics">${escapeHtml(track.lyrics)}</div>${trackInfo}<p class="lyrics-credit">${escapeHtml(release.artist.name)}</p><div class="lyrics-actions"><button class="favorite-toggle ${favoriteTrackIds.has(track.id) ? 'is-favorite' : ''}" type="button" data-toggle-favorite="${escapeHtml(track.id)}" aria-pressed="${favoriteTrackIds.has(track.id)}">${favoriteTrackIds.has(track.id) ? '♥ Salva nas favoritas' : '♡ Adicionar às favoritas'}</button><button class="share-lyrics" type="button" data-copy-lyrics-link>Copiar link da letra ↗</button></div></div>`;
  openDialog(detailDialog);
  if (updateAddress) {
    const trackHash = `#letra/${encodeURIComponent(track.id)}`;
    if (window.location.hash !== trackHash) window.location.hash = trackHash;
  }
}

async function copyLyricsLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    showActionToast('Link copiado!', 'Agora é só mandar a letra para os amigos.');
  } catch {
    showActionToast('Link da letra', 'Copie o endereço da barra do navegador.', 'error');
  }
}

function coverUrl(path) {
  if (!path) return '';
  if (path.startsWith('assets/')) return path;
  return supabaseClient.storage.from('covers').getPublicUrl(path).data.publicUrl;
}

async function loadCatalog() {
  if (!supabaseClient) {
    artists = sampleArtists;
    refresh();
    return;
  }
  const [artistResult, releaseResult, trackResult] = await Promise.all([
    supabaseClient.from('artist_profiles').select('*').order('name'),
    supabaseClient.from('releases').select('*').order('created_at'),
    supabaseClient.from('tracks').select('*').order('track_number')
  ]);
  const error = artistResult.error || releaseResult.error || trackResult.error;
  if (error) throw error;
  artists = artistResult.data.map((artist, index) => ({
    id: artist.id,
    name: artist.name,
    genre: artist.genre || '',
    bio: artist.bio || '',
    initial: [...artist.name][0]?.toUpperCase() || '?',
    image: coverUrl(artist.avatar_path),
    avatarPath: artist.avatar_path,
    color: palette[index % palette.length],
    releases: releaseResult.data.filter((release) => release.artist_id === artist.id).map((release) => ({
      id: release.id,
      title: release.title,
      type: release.kind,
      year: release.release_year,
      releaseDate: release.release_date || '',
      createdAt: release.created_at || '',
      image: coverUrl(release.cover_path),
      coverPath: release.cover_path,
      color: palette[(index + 1) % palette.length],
      tracks: trackResult.data.filter((track) => track.release_id === release.id).map((track) => ({
        id: track.id,
        title: track.title,
        lyrics: track.lyrics,
        credits: track.credits || '',
        details: track.details || '',
        track_number: track.track_number,
        createdAt: track.created_at || ''
      }))
    }))
  }));
  refresh();
}

function populateManageForms() {
  const artistOptions = artists.map((artist) => `<option value="${escapeHtml(artist.id)}">${escapeHtml(artist.name)}</option>`).join('');
  const releaseOptions = allReleases().map((release) => `<option value="${escapeHtml(release.id)}">${escapeHtml(release.artist.name)} — ${escapeHtml(release.title)}</option>`).join('');
  document.querySelector('#lyrics-artist').innerHTML = artistOptions || '<option value="">Cadastre um artista primeiro</option>';
  document.querySelector('#release-artist').innerHTML = artistOptions;
  document.querySelector('#track-release').innerHTML = releaseOptions;
  document.querySelector('#manage-artists').innerHTML = artists.map((artist) => `
    <div class="manage-item"><strong>${escapeHtml(artist.name)}</strong><span>${escapeHtml(artist.genre)}</span><button type="button" data-edit-artist="${escapeHtml(artist.id)}">Editar</button>${currentUserCanDeleteArtists ? `<button class="manage-delete" type="button" data-delete-artist="${escapeHtml(artist.id)}">Excluir</button>` : ''}</div>`).join('');
  document.querySelector('#manage-releases').innerHTML = allReleases().map((release) => `
    <div class="manage-item"><strong>${escapeHtml(release.title)}</strong><span>${escapeHtml(release.artist.name)} · ${release.type === 'album' ? 'álbum' : 'single'}</span><button type="button" data-edit-release="${escapeHtml(release.id)}">Editar</button></div>`).join('');
  document.querySelector('#manage-tracks').innerHTML = allReleases().flatMap((release) => release.tracks.map((track) => `
    <div class="manage-item"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(release.title)}</span><button type="button" data-edit-track="${escapeHtml(track.id)}">Editar</button>${currentUserCanDeleteLyrics ? `<button class="manage-delete" type="button" data-delete-track="${escapeHtml(track.id)}">Excluir letra</button>` : ''}</div>`)).join('');
  updatePostLyricsFields();
}

function updatePostLyricsFields() {
  const mode = document.querySelector('#lyrics-mode').value;
  const artistId = document.querySelector('#lyrics-artist').value;
  const artist = artists.find((item) => item.id === artistId);
  const existingSelect = document.querySelector('#lyrics-existing-release');
  const existingOptions = (artist?.releases || []).map((release) => `<option value="${escapeHtml(release.id)}">${escapeHtml(release.title)} · ${release.type === 'album' ? 'álbum' : 'single'}</option>`).join('');

  document.querySelector('#lyrics-album-title-wrap').hidden = mode !== 'album';
  document.querySelector('#lyrics-album-title').required = mode === 'album';
  document.querySelector('#lyrics-existing-release-wrap').hidden = mode !== 'existing';
  document.querySelector('#lyrics-date-wrap').hidden = mode === 'existing';
  document.querySelector('#lyrics-cover-wrap').hidden = mode === 'existing';
  existingSelect.required = mode === 'existing' && Boolean(existingOptions);
  existingSelect.disabled = !existingOptions;
  existingSelect.innerHTML = existingOptions || '<option value="">Este artista ainda não tem lançamentos</option>';
  renderLyricsPreview();
}

function renderLyricsPreview() {
  const mode = document.querySelector('#lyrics-mode').value;
  const artist = artists.find((item) => item.id === document.querySelector('#lyrics-artist').value);
  const songTitle = document.querySelector('#lyrics-title').value.trim();
  const selectedFile = document.querySelector('#lyrics-cover').files[0] || null;
  if (selectedFile !== previewFileReference) {
    if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    previewFileReference = selectedFile;
    previewImageUrl = selectedFile ? URL.createObjectURL(selectedFile) : '';
  }

  const release = mode === 'existing'
    ? artist?.releases.find((item) => item.id === document.querySelector('#lyrics-existing-release').value)
    : null;
  const releaseTitle = mode === 'existing'
    ? release?.title || 'Escolha um lançamento'
    : mode === 'album'
      ? document.querySelector('#lyrics-album-title').value.trim() || 'Nome do álbum'
      : songTitle || 'Nome do single';
  const releaseType = mode === 'existing'
    ? (release?.type === 'album' ? 'ÁLBUM' : 'SINGLE')
    : mode === 'album' ? 'ÁLBUM NOVO' : 'SINGLE NOVO';
  const releaseDate = mode === 'existing' ? release?.releaseDate : document.querySelector('#lyrics-date').value;
  const releaseDateLabel = formatReleaseDate(releaseDate) || (mode === 'existing' ? release?.year : '');
  const previewType = document.querySelector('#lyrics-preview-type');
  previewType.textContent = releaseDateLabel ? `${releaseType} · ${releaseDateLabel}` : releaseType;
  document.querySelector('#lyrics-preview-release').textContent = releaseTitle;
  document.querySelector('#lyrics-preview-artist').textContent = artist?.name || 'Nome do artista';
  document.querySelector('#lyrics-preview-song').textContent = songTitle || 'Nome da música';
  document.querySelector('#lyrics-preview-text').textContent = document.querySelector('#lyrics-text').value.trim() || 'A letra aparecerá aqui conforme você preencher.';
  const credits = document.querySelector('#lyrics-credits').value.trim();
  const previewCredits = document.querySelector('#lyrics-preview-credits');
  previewCredits.textContent = credits ? `Créditos: ${credits}` : '';
  previewCredits.hidden = !credits;
  const details = document.querySelector('#lyrics-details').value.trim();
  const previewDetails = document.querySelector('#lyrics-preview-details');
  previewDetails.textContent = details ? `Sobre a música: ${details}` : '';
  previewDetails.hidden = !details;

  const cover = document.querySelector('#lyrics-preview-cover');
  cover.style.background = artist?.color || 'linear-gradient(145deg, #79538e, #30233c)';
  const coverUrl = mode === 'existing' ? release?.image : previewImageUrl;
  cover.innerHTML = coverUrl
    ? `<img src="${escapeHtml(coverUrl)}" alt="Prévia da capa de ${escapeHtml(releaseTitle)}">`
    : `<span>${escapeHtml(artist?.initial || 'P')}</span>`;
}

async function updateAuthUI(user) {
  currentUser = user || null;
  currentUserIsEditor = false;
  currentUserCanDeleteArtists = false;
  currentUserCanDeleteLyrics = false;
  currentArtistId = null;
  if (supabaseClient && currentUser?.email) {
    const { data } = await supabaseClient.from('editor_users').select('email').eq('email', currentUser.email.toLowerCase()).maybeSingle();
    currentUserIsEditor = Boolean(data);
    if (currentUserIsEditor) {
      const { data: canDelete, error } = await supabaseClient.rpc('can_delete_artists');
      currentUserCanDeleteArtists = !error && Boolean(canDelete);
      const { data: canDeleteLyrics, error: lyricsError } = await supabaseClient.rpc('can_delete_lyrics');
      currentUserCanDeleteLyrics = !lyricsError && Boolean(canDeleteLyrics);
      const { data: assignment } = await supabaseClient.from('artist_accounts').select('artist_id').eq('user_id', currentUser.id).maybeSingle();
      currentArtistId = assignment?.artist_id || null;
    }
  }
  document.querySelector('#login-button').hidden = Boolean(currentUser);
  document.querySelector('#manage-button').hidden = !currentUserIsEditor;
  document.querySelector('#post-lyrics-button').hidden = !currentUserIsEditor;
  document.querySelector('#logout-button').hidden = !currentUser;
  if (currentUser && !currentUserIsEditor) {
    showMessage('auth-message', 'Sua conta entrou, mas ainda não foi liberada para editar. Peça ao administrador para aprovar seu e-mail.', true);
  } else if (currentUserIsEditor) {
    showMessage('auth-message', `Acesso liberado para ${currentUser.email}.`);
  }
  if (document.body.classList.contains('artist-view')) syncPageWithAddress();
}

async function refreshAfterSave(messageTarget = 'manage-message') {
  await loadCatalog();
  populateManageForms();
  showMessage(messageTarget, 'Salvo! A mudança já está no catálogo compartilhado.');
}

async function uploadCover(file) {
  if (!file) return null;
  if (file.size > 5 * 1024 * 1024) throw new Error('A imagem precisa ter menos de 5 MB.');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Use uma imagem PNG, JPG ou WebP.');
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]/g, '-');
  const filePath = `${Date.now()}-${safeName}`;
  const { error } = await supabaseClient.storage.from('covers').upload(filePath, file);
  if (error) throw error;
  return filePath;
}

function setFormError(error, messageTarget = 'manage-message') {
  showMessage(messageTarget, error.message || 'Não consegui salvar. Confira a conexão e tente novamente.', true);
}

async function saveArtist(event) {
  event.preventDefault();
  if (!currentUserIsEditor) return;
  try {
    const id = document.querySelector('#artist-id').value;
    let avatarPath = document.querySelector('#artist-avatar-path').value || null;
    const selectedFile = document.querySelector('#artist-avatar').files[0];
    if (selectedFile) avatarPath = await uploadCover(selectedFile);
    const record = {
      name: document.querySelector('#artist-name').value.trim(),
      genre: document.querySelector('#artist-genre').value.trim(),
      bio: document.querySelector('#artist-bio').value.trim(),
      avatar_path: avatarPath
    };
    const request = id
      ? supabaseClient.from('artist_profiles').update(record).eq('id', id)
      : supabaseClient.from('artist_profiles').insert(record);
    const { error } = await request;
    if (error) throw error;
    event.target.reset();
    document.querySelector('#artist-id').value = '';
    document.querySelector('#artist-avatar-path').value = '';
    await refreshAfterSave();
  } catch (error) { setFormError(error); }
}

async function saveRelease(event) {
  event.preventDefault();
  if (!currentUserIsEditor) return;
  try {
    const id = document.querySelector('#release-id').value;
    let coverPath = document.querySelector('#release-cover-path').value || null;
    const selectedFile = document.querySelector('#release-cover').files[0];
    if (selectedFile) coverPath = await uploadCover(selectedFile);
    const yearInput = document.querySelector('#release-year').value;
    const releaseDate = document.querySelector('#release-date').value;
    const record = {
      artist_id: document.querySelector('#release-artist').value,
      title: document.querySelector('#release-title').value.trim(),
      kind: document.querySelector('#release-kind').value,
      release_year: yearInput ? Number(yearInput) : releaseDate ? Number(releaseDate.slice(0, 4)) : null,
      release_date: releaseDate || null,
      cover_path: coverPath
    };
    const request = id
      ? supabaseClient.from('releases').update(record).eq('id', id)
      : supabaseClient.from('releases').insert(record);
    const { error } = await request;
    if (error) throw error;
    event.target.reset();
    document.querySelector('#release-id').value = '';
    document.querySelector('#release-cover-path').value = '';
    await refreshAfterSave('lyrics-message');
  } catch (error) { setFormError(error, 'lyrics-message'); }
}

async function saveTrack(event) {
  event.preventDefault();
  if (!currentUserIsEditor) return;
  const id = document.querySelector('#track-id').value;
  const releaseId = document.querySelector('#track-release').value;
  const chosenRelease = allReleases().find((release) => release.id === releaseId);
  const existingTrack = chosenRelease?.tracks.find((track) => track.id === id);
  const record = {
    release_id: releaseId,
    title: document.querySelector('#track-title').value.trim(),
    lyrics: document.querySelector('#track-lyrics').value.trim(),
    credits: document.querySelector('#track-credits').value.trim(),
    details: document.querySelector('#track-details').value.trim(),
    track_number: existingTrack?.track_number || (chosenRelease?.tracks.length || 0) + 1
  };
  const request = id
    ? supabaseClient.from('tracks').update(record).eq('id', id)
    : supabaseClient.from('tracks').insert(record);
  const { error } = await request;
  if (error) return setFormError(error, 'lyrics-message');
  event.target.reset();
  document.querySelector('#track-id').value = '';
  await refreshAfterSave('lyrics-message');
}

async function postLyrics(event) {
  event.preventDefault();
  if (!currentUserIsEditor || !supabaseClient) return;
  const mode = document.querySelector('#lyrics-mode').value;
  const artistId = document.querySelector('#lyrics-artist').value;
  const songTitle = document.querySelector('#lyrics-title').value.trim();
  const lyrics = document.querySelector('#lyrics-text').value.trim();
  const credits = document.querySelector('#lyrics-credits').value.trim();
  const details = document.querySelector('#lyrics-details').value.trim();
  let releaseId = '';
  let createdRelease = false;

  try {
    if (mode === 'existing') {
      releaseId = document.querySelector('#lyrics-existing-release').value;
      if (!releaseId) throw new Error('Escolha um lançamento ou selecione uma opção para criar um novo.');
    } else {
      const coverFile = document.querySelector('#lyrics-cover').files[0];
      const coverPath = coverFile ? await uploadCover(coverFile) : null;
      const releaseDate = document.querySelector('#lyrics-date').value;
      const record = {
        artist_id: artistId,
        title: mode === 'album' ? document.querySelector('#lyrics-album-title').value.trim() : songTitle,
        kind: mode === 'album' ? 'album' : 'single',
        release_year: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
        release_date: releaseDate || null,
        cover_path: coverPath
      };
      const { data, error } = await supabaseClient.from('releases').insert(record).select('id').single();
      if (error) throw error;
      releaseId = data.id;
      createdRelease = true;
    }

    const release = allReleases().find((item) => item.id === releaseId);
    const { error } = await supabaseClient.from('tracks').insert({
      release_id: releaseId,
      title: songTitle,
      lyrics,
      credits,
      details,
      track_number: release ? release.tracks.length + 1 : 1
    });
    if (error) throw error;

    event.target.reset();
    await loadCatalog();
    populateManageForms();
    showMessage('lyrics-message', `${songTitle} foi publicada!`);
    const publishedArtist = artists.find((item) => item.id === artistId);
    postLyricsDialog.close();
    showActionToast('Letra publicada!', `${songTitle} · ${publishedArtist?.name || 'PsicoLírico'} já está no catálogo.`);
  } catch (error) {
    if (createdRelease) {
      await loadCatalog();
      populateManageForms();
    }
    const message = createdRelease
      ? `O lançamento foi criado, mas a letra não foi salva. Tente novamente escolhendo o lançamento existente. ${error.message || ''}`
      : error.message || 'Não consegui publicar. Confira a conexão e tente novamente.';
    showMessage('lyrics-message', message, true);
  }
}

async function deleteTrack(trackId) {
  if (!currentUserCanDeleteLyrics || !supabaseClient) return;
  const release = allReleases().find((item) => item.tracks.some((track) => track.id === trackId));
  const track = release?.tracks.find((item) => item.id === trackId);
  if (!release || !track) return;

  const removesSingle = release.type === 'single' && release.tracks.length === 1;
  const extraNotice = removesSingle
    ? ` O single “${release.title}” também será removido, pois não terá mais nenhuma música.`
    : release.type === 'album'
      ? ` O álbum “${release.title}” continuará no catálogo.`
      : '';
  if (!window.confirm(`Excluir a letra de “${track.title}”? Essa ação não pode ser desfeita.${extraNotice}`)) return;

  try {
    const { error } = await supabaseClient.rpc('delete_lyric_track', { target_track_id: trackId });
    if (error) throw error;
    await loadCatalog();
    populateManageForms();
    postLyricsDialog.close();
    const message = removesSingle
      ? `O single “${release.title}” e sua letra foram removidos do catálogo.`
      : `A letra de “${track.title}” foi removida do catálogo.`;
    showActionToast('Letra excluída', message);
  } catch (error) { setFormError(error, 'lyrics-message'); }
}

function editArtist(artistId) {
  const artist = artists.find((item) => item.id === artistId);
  if (!artist) return;
  document.querySelector('#artist-id').value = artist.id;
  document.querySelector('#artist-avatar-path').value = artist.avatarPath || '';
  document.querySelector('#artist-avatar').value = '';
  document.querySelector('#artist-name').value = artist.name;
  document.querySelector('#artist-genre').value = artist.genre;
  document.querySelector('#artist-bio').value = artist.bio;
  document.querySelector('#artist-name').focus();
}

async function deleteArtist(artistId) {
  if (!currentUserCanDeleteArtists || !supabaseClient) return;
  const artist = artists.find((item) => item.id === artistId);
  if (!artist) return;
  const releaseCount = artist.releases.length;
  const trackCount = artist.releases.reduce((total, release) => total + release.tracks.length, 0);
  const contents = `${releaseCount} ${releaseCount === 1 ? 'lançamento' : 'lançamentos'} e ${trackCount} ${trackCount === 1 ? 'letra' : 'letras'}`;
  const confirmed = window.confirm(`Excluir o perfil de ${artist.name}? Isso também apagará ${contents}. Essa ação não pode ser desfeita.`);
  if (!confirmed) return;
  try {
    const { error } = await supabaseClient.from('artist_profiles').delete().eq('id', artistId);
    if (error) throw error;
    if (document.querySelector('#artist-id').value === artistId) document.querySelector('#artist-form').reset();
    await loadCatalog();
    populateManageForms();
    if (window.location.hash === `#artista/${encodeURIComponent(artistId)}`) window.location.hash = '#inicio';
    showMessage('manage-message', `Perfil de ${artist.name} excluído. ${contents[0].toUpperCase()}${contents.slice(1)} também foram apagados.`);
  } catch (error) { setFormError(error); }
}

function editRelease(releaseId) {
  const release = allReleases().find((item) => item.id === releaseId);
  if (!release) return;
  document.querySelector('#release-id').value = release.id;
  document.querySelector('#release-cover-path').value = release.coverPath || '';
  document.querySelector('#release-artist').value = release.artist.id;
  document.querySelector('#release-title').value = release.title;
  document.querySelector('#release-kind').value = release.type;
  document.querySelector('#release-year').value = release.year || '';
  document.querySelector('#release-date').value = release.releaseDate || '';
  document.querySelector('#release-title').focus();
}

function editTrack(trackId) {
  for (const release of allReleases()) {
    const track = release.tracks.find((item) => item.id === trackId);
    if (!track) continue;
    document.querySelector('#track-id').value = track.id;
    document.querySelector('#track-release').value = release.id;
    document.querySelector('#track-title').value = track.title;
    document.querySelector('#track-credits').value = track.credits || '';
    document.querySelector('#track-details').value = track.details || '';
    document.querySelector('#track-lyrics').value = track.lyrics;
    document.querySelector('#track-title').focus();
    return;
  }
}

function setAuthMode(createAccount) {
  document.querySelector('#login-form').hidden = createAccount;
  document.querySelector('#signup-form').hidden = !createAccount;
  document.querySelector('#new-password-form').hidden = true;
  document.querySelector('#forgot-password-button').hidden = createAccount;
  document.querySelector('#auth-mode-toggle').hidden = false;
  document.querySelector('#auth-title').textContent = createAccount ? 'Criar conta' : 'Entrar';
  document.querySelector('#auth-mode-toggle').textContent = createAccount ? 'Já tenho conta — entrar' : 'Primeira vez? Criar conta';
  showMessage('auth-message', '');
}

function showPasswordRecoveryForm() {
  document.querySelector('#login-form').hidden = true;
  document.querySelector('#signup-form').hidden = true;
  document.querySelector('#new-password-form').hidden = false;
  document.querySelector('#forgot-password-button').hidden = true;
  document.querySelector('#auth-mode-toggle').hidden = true;
  document.querySelector('#auth-title').textContent = 'Criar nova senha';
  showMessage('auth-message', 'Digite uma senha nova com pelo menos 8 caracteres.');
  openDialog(authDialog);
  document.querySelector('#new-password').focus();
}

function explainAuthError(error, action) {
  const message = String(error?.message || '').toLowerCase();
  if (message.includes('email not confirmed')) return 'Seu e-mail ainda não foi confirmado. Procure a mensagem do PsicoLírico na caixa de entrada e no spam.';
  if (message.includes('invalid login credentials')) return 'E-mail ou senha não conferem. Se não lembra a senha, use “Esqueci minha senha”; se nunca criou uma conta, escolha “Primeira vez? Criar conta”.';
  if (message.includes('already registered') || message.includes('already exists') || message.includes('user_already_exists')) return 'Já existe uma conta com esse e-mail. Use “Esqueci minha senha” para criar uma senha nova.';
  if (message.includes('redirect_to') || message.includes('redirect url')) return 'O endereço do site ainda não foi liberado nos redirecionamentos de autenticação do Supabase. Peça ajuda para ajustar essa configuração.';
  if (message.includes('password') && (message.includes('least') || message.includes('short'))) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (message.includes('rate limit') || message.includes('too many requests')) return 'Foram feitas muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
  return action === 'signup'
    ? 'Não consegui criar a conta. Confira o e-mail e tente uma senha com pelo menos 8 caracteres.'
    : 'Não consegui entrar. Confira o e-mail e a senha, ou use “Esqueci minha senha”.';
}

async function requestPasswordReset() {
  if (!supabaseClient) {
    showMessage('auth-message', 'Abra o site pelo endereço publicado para recuperar a senha.', true);
    return;
  }
  const email = document.querySelector('#login-email').value.trim().toLowerCase();
  if (!email) {
    showMessage('auth-message', 'Digite seu e-mail no campo acima e clique em “Esqueci minha senha”.', true);
    document.querySelector('#login-email').focus();
    return;
  }
  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) return showMessage('auth-message', explainAuthError(error, 'reset'), true);
  showMessage('auth-message', 'Se houver uma conta para esse e-mail, enviaremos um link para redefinir a senha. Confira também o spam.');
}

async function saveNewPassword(event) {
  event.preventDefault();
  const password = document.querySelector('#new-password').value;
  const { error } = await supabaseClient.auth.updateUser({ password });
  if (error) return showMessage('auth-message', explainAuthError(error, 'reset'), true);
  await supabaseClient.auth.signOut({ scope: 'local' });
  await updateAuthUI(null);
  document.querySelector('#new-password').value = '';
  setAuthMode(false);
  showMessage('auth-message', 'Senha alterada. Agora entre com seu e-mail e a nova senha.');
}

async function start() {
  refresh();
  document.querySelectorAll('.filter').forEach((button) => button.addEventListener('click', () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll('.filter').forEach((item) => item.classList.toggle('is-active', item === button));
    refresh();
  }));
  searchInput.addEventListener('input', refresh);
  artistPage.addEventListener('submit', saveArtistPost);
  document.addEventListener('click', (event) => {
    const searchTrackButton = event.target.closest('[data-search-track]');
    if (searchTrackButton) {
      showLyrics(searchTrackButton.dataset.searchTrack, Number(searchTrackButton.dataset.searchTrackIndex));
      return;
    }
    const favoriteToggle = event.target.closest('[data-toggle-favorite]');
    if (favoriteToggle) {
      toggleFavorite(favoriteToggle.dataset.toggleFavorite);
      return;
    }
    if (event.target.closest('[data-copy-lyrics-link]')) {
      copyLyricsLink();
      return;
    }
    if (event.target.closest('[data-home]')) {
      window.location.hash = '#inicio';
      return;
    }
    const newFeedPostButton = event.target.closest('[data-new-feed-post]');
    if (newFeedPostButton) {
      const form = artistPage.querySelector('#artist-post-form');
      if (form) { form.hidden = false; form.elements.title.focus(); }
      return;
    }
    if (event.target.closest('[data-cancel-feed-post]')) {
      const form = artistPage.querySelector('#artist-post-form');
      if (form) { form.reset(); form.hidden = true; }
      return;
    }
    const editFeedPostButton = event.target.closest('[data-edit-feed-post]');
    if (editFeedPostButton) {
      editingArtistPostId = editFeedPostButton.dataset.editFeedPost;
      loadArtistFeed(artistPage.dataset.artistId);
      return;
    }
    if (event.target.closest('[data-cancel-feed-edit]')) {
      editingArtistPostId = null;
      loadArtistFeed(artistPage.dataset.artistId);
      return;
    }
    const deleteFeedPostButton = event.target.closest('[data-delete-feed-post]');
    if (deleteFeedPostButton) {
      deleteArtistPost(deleteFeedPostButton.dataset.deleteFeedPost);
      return;
    }
    const artistCard = event.target.closest('[data-artist]');
    if (artistCard) showArtist(artistCard.dataset.artist);
    const editArtistButton = event.target.closest('[data-edit-artist]');
    if (editArtistButton) editArtist(editArtistButton.dataset.editArtist);
    const deleteArtistButton = event.target.closest('[data-delete-artist]');
    if (deleteArtistButton) deleteArtist(deleteArtistButton.dataset.deleteArtist);
    const editReleaseButton = event.target.closest('[data-edit-release]');
    if (editReleaseButton) editRelease(editReleaseButton.dataset.editRelease);
    const editTrackButton = event.target.closest('[data-edit-track]');
    if (editTrackButton) editTrack(editTrackButton.dataset.editTrack);
    const deleteTrackButton = event.target.closest('[data-delete-track]');
    if (deleteTrackButton) deleteTrack(deleteTrackButton.dataset.deleteTrack);
    const lyricRow = event.target.closest('[data-lyrics]');
    const favoriteCard = event.target.closest('[data-favorite-lyrics]');
    if (favoriteCard) {
      const release = allReleases().find((item) => item.tracks.some((track) => track.id === favoriteCard.dataset.favoriteLyrics));
      const trackIndex = release?.tracks.findIndex((track) => track.id === favoriteCard.dataset.favoriteLyrics) ?? -1;
      if (release && trackIndex >= 0) showLyrics(release.id, trackIndex);
      return;
    }
    if (lyricRow) showLyrics(lyricRow.dataset.release, Number(lyricRow.dataset.lyrics));
    const releaseCard = event.target.closest('[data-release]');
    if (releaseCard && !lyricRow) showRelease(releaseCard.dataset.release);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && document.activeElement !== searchInput) {
      event.preventDefault();
      searchInput.focus();
    }
    if (event.key === 'Enter' && event.target.matches('.release-card')) showRelease(event.target.dataset.release);
  });
  window.addEventListener('hashchange', syncPageWithAddress);
  document.querySelectorAll('.dialog-close').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));
  document.querySelectorAll('dialog').forEach((dialog) => dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  }));
  document.querySelector('#action-toast-close').addEventListener('click', hideActionToast);

  document.querySelector('#login-button').addEventListener('click', () => {
    if (!supabaseClient) {
      const message = hasSupabaseConfig
        ? 'O banco está pronto. O login será ativado quando o site estiver em um endereço web; esta prévia está aberta como arquivo local.'
        : 'Ainda falta configurar o banco compartilhado. Vamos fazer isso nesta etapa.';
      showMessage('auth-message', message, true);
    }
    openDialog(authDialog);
  });
  document.querySelector('#forgot-password-button').addEventListener('click', requestPasswordReset);
  document.querySelector('#new-password-form').addEventListener('submit', saveNewPassword);
  document.querySelector('#manage-button').addEventListener('click', () => {
    populateManageForms();
    showMessage('manage-message', '');
    openDialog(manageDialog);
  });
  document.querySelector('#post-lyrics-button').addEventListener('click', () => {
    populateManageForms();
    showMessage('lyrics-message', '');
    openDialog(postLyricsDialog);
  });
  document.querySelector('#lyrics-artist').addEventListener('change', updatePostLyricsFields);
  document.querySelector('#lyrics-mode').addEventListener('change', updatePostLyricsFields);
  document.querySelector('#lyrics-existing-release').addEventListener('change', renderLyricsPreview);
  ['#lyrics-title', '#lyrics-album-title', '#lyrics-text', '#lyrics-date', '#lyrics-credits', '#lyrics-details'].forEach((selector) => {
    document.querySelector(selector).addEventListener('input', renderLyricsPreview);
  });
  document.querySelector('#lyrics-cover').addEventListener('change', renderLyricsPreview);
  document.querySelector('#logout-button').addEventListener('click', async () => {
    await supabaseClient?.auth.signOut({ scope: 'local' });
    await updateAuthUI(null);
  });
  document.querySelector('#login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!supabaseClient) {
      const message = hasSupabaseConfig
        ? 'Abra o site por um endereço web para usar o banco. Esta prévia local não permite login compartilhado.'
        : 'Antes do login, crie o projeto Supabase e preencha URL e chave pública no arquivo config.js.';
      showMessage('auth-message', message, true);
      return;
    }
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: document.querySelector('#login-email').value.trim(),
      password: document.querySelector('#login-password').value
    });
    if (error) return showMessage('auth-message', explainAuthError(error, 'login'), true);
    await updateAuthUI(data.user);
    if (currentUserIsEditor) authDialog.close();
  });
  document.querySelector('#auth-mode-toggle').addEventListener('click', () => {
    setAuthMode(document.querySelector('#signup-form').hidden);
  });
  document.querySelector('#signup-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!supabaseClient) {
      const message = hasSupabaseConfig
        ? 'Abra o site por um endereço web para criar contas. Esta prévia local não permite login compartilhado.'
        : 'Antes de criar contas, configure o banco no arquivo config.js.';
      showMessage('auth-message', message, true);
      return;
    }
    const email = document.querySelector('#signup-email').value.trim().toLowerCase();
    const password = document.querySelector('#signup-password').value;
    const options = window.location.protocol === 'http:' || window.location.protocol === 'https:'
      ? { emailRedirectTo: `${window.location.origin}${window.location.pathname}` }
      : {};
    const { data, error } = await supabaseClient.auth.signUp({ email, password, options });
    if (error) return showMessage('auth-message', explainAuthError(error, 'signup'), true);
    if (data.session) {
      await updateAuthUI(data.user);
      if (currentUserIsEditor) authDialog.close();
    } else {
      showMessage('auth-message', 'Conta criada. Confirme o e-mail; depois entre aqui com a senha que escolheu.');
    }
  });
  document.querySelector('#artist-form').addEventListener('submit', saveArtist);
  document.querySelector('#post-lyrics-form').addEventListener('submit', postLyrics);
  document.querySelector('#release-form').addEventListener('submit', saveRelease);
  document.querySelector('#track-form').addEventListener('submit', saveTrack);

  if (supabaseClient) {
    try {
      supabaseClient.auth.onAuthStateChange((event, session) => {
        setTimeout(() => {
          if (event === 'PASSWORD_RECOVERY') showPasswordRecoveryForm();
          updateAuthUI(session?.user || null);
        }, 0);
      });
      await loadCatalog();
      const { data: { session } } = await supabaseClient.auth.getSession();
      await updateAuthUI(session?.user || null);
      if (window.location.hash.includes('type=recovery')) showPasswordRecoveryForm();
    } catch (error) {
      artists = [];
      refresh();
      showMessage('empty-state', 'Não consegui acessar o banco. Confira a configuração do Supabase.', true);
      emptyState.hidden = false;
    }
  } else {
    showMessage('empty-state', 'Modo de demonstração: o conteúdo ainda está salvo nos arquivos do site.', false);
  }
  syncPageWithAddress();
}

start();
