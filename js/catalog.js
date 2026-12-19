/* =========================================================
   Marianao Solar Energy — catálogo público
   - Sin SDK de Supabase en la portada: solo fetch REST.
   - Catálogo de respaldo/caché para cargar al instante.
   - Comentarios anónimos enviados como pendientes.
   ========================================================= */
(function () {
  'use strict';

  const CFG = window.MS_CONFIG || {};
  const FALLBACK = window.MS_FALLBACK || { products: [], reviews: [] };

  const CATEGORY_LABELS = {
    paneles: 'Paneles Solares',
    baterias: 'Baterías de Litio',
    inversores: 'Inversores',
    bicicletas: 'Bicicletas Eléctricas',
    motos: 'Motos Eléctricas',
    kits: 'Kits Solares',
    cables: 'Cables y Accesorios'
  };
  const CATEGORY_ORDER = ['paneles', 'baterias', 'inversores', 'bicicletas', 'motos', 'kits', 'cables'];
  const PLACEHOLDER_BY_CATEGORY = {
    paneles: 'img/placeholders/paneles.svg',
    baterias: 'img/placeholders/baterias.svg',
    inversores: 'img/placeholders/inversores.svg',
    bicicletas: 'img/placeholders/bicicletas.svg',
    motos: 'img/placeholders/motos.svg',
    kits: 'img/placeholders/kits.svg',
    cables: 'img/placeholders/cables.svg'
  };
  const PLACEHOLDER_DEFAULT = 'img/placeholders/default.svg';
  const CACHE_KEY = 'ms_catalog_v1';
  const FAVORITES_KEY = 'ms_favorites_v1';

  const state = {
    products: [],
    reviews: [],
    category: 'all',
    query: '',
    favorites: new Set(readJson(FAVORITES_KEY, [])),
    currentProduct: null,
    formOpenedAt: 0,
    statusTimer: null
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* sin espacio o modo privado */ }
  }

  function normalizeProducts(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((product) => product && product.activo !== false)
      .map((product) => ({
        ...product,
        precio: Number(product.precio) || 0,
        descripcion: product.descripcion || '',
        categoria: product.categoria || 'otros',
        disponible: product.disponible !== false,
        imagen_url: product.imagen_url || '',
        imagen_thumb_url: product.imagen_thumb_url || ''
      }));
  }

  function isApproved(review) {
    return review && (review.approved === true || review.approved === 'true' || review.aprobado === true);
  }

  function approvedReviews() {
    return (Array.isArray(state.reviews) ? state.reviews : []).filter(isApproved);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function safeUrl(value) {
    const url = String(value == null ? '' : value).trim();
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    if (/^(\.{0,2}\/|img\/|assets\/)/.test(url)) return url;
    return '';
  }

  function categoryLabel(category) {
    if (CATEGORY_LABELS[category]) return CATEGORY_LABELS[category];
    const text = String(category || 'Otros').replace(/[_-]+/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function placeholderFor(category) {
    return PLACEHOLDER_BY_CATEGORY[category] || PLACEHOLDER_DEFAULT;
  }

  function formatPrice(price) {
    const value = Number(price);
    if (!Number.isFinite(value)) return '—';
    return new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(value);
  }

  function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
    } catch (error) {
      return '';
    }
  }

  function stars(rating) {
    const n = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }

  function icon(name, extraClass = '') {
    return `<svg class="icon${extraClass ? ' ' + extraClass : ''}" aria-hidden="true"><use href="assets/icons.svg#i-${escapeHtml(name)}"></use></svg>`;
  }

  function whatsappUrl(message) {
    const phone = String(CFG.whatsapp || '').replace(/\D/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
  }

  function showToast(message, isError) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('error', !!isError);
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 4200);
  }

  function setCatalogStatus(message) {
    const el = $('#catalogStatus');
    if (!el) return;
    if (!message) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.textContent = message;
  }

  function debounce(fn, wait) {
    let timer;
    return (...args) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => fn(...args), wait);
    };
  }

  function initMenu() {
    const button = $('#menuToggle');
    const nav = $('#navLinks');
    const backdrop = $('#navBackdrop');
    if (!button || !nav) return;

    const setOpen = (open) => {
      document.body.classList.toggle('menu-open', open);
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
      const use = button.querySelector('use');
      if (use) use.setAttribute('href', open ? 'assets/icons.svg#i-x' : 'assets/icons.svg#i-menu');
      if (backdrop) backdrop.hidden = !open;
    };

    button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false);
    });
    if (backdrop) backdrop.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && document.body.classList.contains('menu-open')) setOpen(false);
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 860 && document.body.classList.contains('menu-open')) setOpen(false);
    });
  }

  function initSearch() {
    const input = $('#searchInput');
    if (!input) return;
    const onInput = debounce(() => {
      state.query = input.value.trim().toLowerCase();
      renderProducts();
    }, 120);
    input.addEventListener('input', onInput);
  }

  function initFilters() {
    const bar = $('#categoryBar');
    if (!bar) return;
    bar.addEventListener('click', (event) => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      state.category = button.dataset.category || 'all';
      renderCategories();
      renderProducts();
    });

    const clear = $('#clearFilters');
    if (clear) {
      clear.addEventListener('click', () => {
        state.category = 'all';
        state.query = '';
        const input = $('#searchInput');
        if (input) input.value = '';
        renderCategories();
        renderProducts();
      });
    }
  }

  function initImageFallback() {
    document.addEventListener('error', (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement)) return;
      const fallback = img.dataset.fallback;
      if (!fallback) return;
      img.removeAttribute('data-fallback');
      if (img.getAttribute('src') !== fallback) img.setAttribute('src', fallback);
    }, true);
  }

  function initDialog() {
    const dialog = $('#productDialog');
    const close = $('#dialogClose');
    if (!dialog) return;

    const closeDialog = () => {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    };

    if (close) close.addEventListener('click', closeDialog);
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog();
    });
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('dialog-open');
      state.currentProduct = null;
    });
  }

  function updateCount(count) {
    const el = $('#resultCount');
    if (!el) return;
    el.textContent = count === 1 ? '1 equipo' : `${count} equipos`;
  }

  function renderCategories() {
    const bar = $('#categoryBar');
    if (!bar) return;
    const categories = [...new Set(state.products.map((p) => p.categoria))];
    categories.sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      if (ia === -1 && ib === -1) return categoryLabel(a).localeCompare(categoryLabel(b), 'es');
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    if (state.category !== 'all' && !categories.includes(state.category)) state.category = 'all';

    const items = [{ value: 'all', label: 'Todos' }]
      .concat(categories.map((value) => ({ value, label: categoryLabel(value) })));

    bar.innerHTML = items.map((item) => `
      <button class="cat-btn" type="button" data-category="${escapeHtml(item.value)}"
              aria-pressed="${state.category === item.value ? 'true' : 'false'}">
        ${escapeHtml(item.label)}
      </button>
    `).join('');
  }

  function filteredProducts() {
    const query = state.query;
    return state.products.filter((product) => {
      if (state.category !== 'all' && product.categoria !== state.category) return false;
      if (!query) return true;
      const haystack = [
        product.nombre,
        product.descripcion,
        categoryLabel(product.categoria)
      ].join(' ').toLowerCase();
      return haystack.includes(query);
    });
  }

  function renderProducts() {
    const grid = $('#productGrid');
    const empty = $('#catalogEmpty');
    if (!grid) return;
    const list = filteredProducts();
    updateCount(list.length);

    if (empty) empty.hidden = list.length > 0;

    grid.innerHTML = list.map((product) => {
      const available = product.disponible !== false;
      const fallback = placeholderFor(product.categoria);
      const image = safeUrl(product.imagen_thumb_url || product.imagen_url) || fallback;
      const favorite = state.favorites.has(String(product.id));
      const message = `Hola, me interesa cotizar: ${product.nombre} — ${formatPrice(product.precio)} ${CFG.currency || 'USD'}.`;
      const description = product.descripcion
        ? `<p class="product-desc">${escapeHtml(product.descripcion)}</p>`
        : '';
      return `
        <article class="product-card" data-id="${escapeHtml(product.id)}">
          <div class="product-media">
            <img src="${escapeHtml(image)}" alt="${escapeHtml(product.nombre)}"
                 width="600" height="450" loading="lazy" decoding="async"
                 data-fallback="${escapeHtml(fallback)}">
            <span class="badge ${available ? 'badge-available' : 'badge-soldout'}">${available ? 'Disponible' : 'Agotado'}</span>
            <button class="favorite-btn ${favorite ? 'liked' : ''}" type="button"
                    data-favorite="${escapeHtml(product.id)}"
                    aria-pressed="${favorite ? 'true' : 'false'}"
                    aria-label="${favorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}">
              ${icon('heart')}
            </button>
          </div>
          <div class="product-body">
            <span class="product-category">${escapeHtml(categoryLabel(product.categoria))}</span>
            <h3 class="product-title">${escapeHtml(product.nombre)}</h3>
            ${description}
            <div class="price-row">
              <span class="price">$${formatPrice(product.precio)} <small>${escapeHtml(CFG.currency || 'USD')}</small></span>
              <button class="btn-detail" type="button" data-detail="${escapeHtml(product.id)}">Ver detalles</button>
            </div>
            <a class="btn-card-wa" href="${escapeHtml(whatsappUrl(message))}" target="_blank" rel="noopener">
              ${icon('whatsapp', 'icon--fill')} Consultar por WhatsApp
            </a>
          </div>
        </article>
      `;
    }).join('');

    grid.dataset.loaded = 'true';
  }

  function renderTestimonials() {
    const grid = $('#testimonialsGrid');
    if (!grid) return;
    const reviews = approvedReviews()
      .slice()
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
      .slice(0, 6);

    if (!reviews.length) {
      grid.innerHTML = '<p class="comments-empty">Aún no hay opiniones aprobadas. Puedes dejar la primera desde la ficha de un producto.</p>';
      return;
    }

    grid.innerHTML = reviews.map((review) => `
      <article class="testimonial-card">
        <div class="stars" aria-label="${Number(review.rating) || 0} de 5 estrellas">${stars(review.rating)}</div>
        <p class="testimonial-text">“${escapeHtml(review.comentario)}”</p>
        <p class="testimonial-author">${escapeHtml(review.nombre_usuario || 'Cliente')}
          <span class="testimonial-date">${escapeHtml(formatDate(review.created_at))}</span>
        </p>
      </article>
    `).join('');
  }

  function toggleFavorite(id) {
    const key = String(id);
    if (state.favorites.has(key)) state.favorites.delete(key);
    else state.favorites.add(key);
    writeJson(FAVORITES_KEY, [...state.favorites]);
    renderProducts();
  }

  function renderAll() {
    renderCategories();
    renderProducts();
    renderTestimonials();
  }

  function openProduct(id) {
    const product = state.products.find((item) => String(item.id) === String(id));
    if (!product) {
      showToast('No encontramos ese producto.', true);
      return;
    }

    const dialog = $('#productDialog');
    const container = $('#productDetail');
    if (!dialog || !container) return;

    state.currentProduct = product;
    state.formOpenedAt = Date.now();

    const available = product.disponible !== false;
    const fallback = placeholderFor(product.categoria);
    const image = safeUrl(product.imagen_thumb_url || product.imagen_url) || fallback;
    const imageFull = safeUrl(product.imagen_url) || image;
    const comments = approvedReviews()
      .filter((review) => String(review.producto_id) === String(product.id))
      .slice()
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    const message = `Hola, me interesa cotizar: ${product.nombre} — ${formatPrice(product.precio)} ${CFG.currency || 'USD'}.`;

    const commentsHtml = comments.length
      ? comments.map((review) => `
          <article class="comment">
            <div class="comment-head">
              <span class="comment-name">${escapeHtml(review.nombre_usuario || 'Cliente')}</span>
              <span class="comment-date">${escapeHtml(formatDate(review.created_at))}</span>
            </div>
            <div class="comment-stars" aria-label="${Number(review.rating) || 0} de 5 estrellas">${stars(review.rating)}</div>
            <p class="comment-text">${escapeHtml(review.comentario)}</p>
          </article>
        `).join('')
      : '<p class="comments-empty">Aún no hay comentarios para este equipo. Puedes ser el primero.</p>';

    const ratings = [5, 4, 3, 2, 1].map((n) => `
      <input type="radio" id="rate${n}" name="rating" value="${n}" ${n === 5 ? 'checked' : ''}>
      <label for="rate${n}" aria-label="${n} estrella${n === 1 ? '' : 's'}">★</label>
    `).join('');

    container.innerHTML = `
      <div class="detail-grid">
        <div class="detail-media">
          <img src="${escapeHtml(imageFull)}" alt="${escapeHtml(product.nombre)}"
               width="1100" height="825" decoding="async"
               data-fallback="${escapeHtml(fallback)}">
        </div>
        <div class="detail-info">
          <span class="detail-category">${escapeHtml(categoryLabel(product.categoria))}</span>
          <h2 class="detail-title" id="detailTitle">${escapeHtml(product.nombre)}</h2>
          <span class="detail-status ${available ? 'ok' : 'sold'}">${available ? 'Disponible' : 'Agotado'}</span>
          <p class="detail-price">$${formatPrice(product.precio)} <small>${escapeHtml(CFG.currency || 'USD')}</small></p>
          <p class="detail-desc">${escapeHtml(product.descripcion || 'Escríbenos por WhatsApp para conocer especificaciones, garantía y disponibilidad.')}</p>
          <div class="detail-actions">
            <a class="btn btn-whatsapp" href="${escapeHtml(whatsappUrl(message))}" target="_blank" rel="noopener">
              ${icon('whatsapp', 'icon--fill')} Consultar por WhatsApp
            </a>
          </div>
          <p class="detail-note">Precio sujeto a disponibilidad. Imagen de referencia; la foto real del equipo puede variar. La asesoría no tiene compromiso.</p>
        </div>
      </div>

      <section class="comments" aria-labelledby="commentsTitle">
        <h3 id="commentsTitle">Comentarios (${comments.length})</h3>
        <p class="comments-intro">Cuéntanos tu experiencia con este equipo. Los comentarios se publican después de revisión.</p>
        ${commentsHtml}
        <form class="comment-form" id="commentForm" novalidate>
          <div class="field">
            <label for="commentName">Nombre</label>
            <input id="commentName" name="name" type="text" maxlength="80" minlength="2"
                   autocomplete="name" placeholder="Tu nombre" required>
          </div>
          <div class="field">
            <span>Puntuación</span>
            <div class="rating-group" role="radiogroup" aria-label="Puntuación de 1 a 5 estrellas">
              ${ratings}
            </div>
            <span class="rating-hint">Selecciona de 1 a 5 estrellas.</span>
          </div>
          <div class="field">
            <label for="commentText">Comentario</label>
            <textarea id="commentText" name="comment" maxlength="1000" minlength="5"
                      placeholder="¿Cómo fue tu experiencia?" required></textarea>
          </div>
          <div class="hp-field" aria-hidden="true">
            <label for="commentWebsite">Sitio web</label>
            <input id="commentWebsite" name="website" type="text" tabindex="-1" autocomplete="off">
          </div>
          <div class="form-status" id="commentStatus" role="status" aria-live="polite"></div>
          <button class="btn btn-primary" type="submit" id="commentSubmit">Enviar comentario</button>
          <p class="privacy-note">No pedimos correo ni teléfono. Al enviar aceptas que tu nombre y comentario se publiquen si se aprueban.</p>
        </form>
      </section>
    `;

    const form = $('#commentForm', container);
    if (form) form.addEventListener('submit', submitComment);

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.documentElement.classList.add('dialog-open');
    if (closeFocus()) closeFocus().focus();
  }

  function closeFocus() {
    return $('#dialogClose');
  }

  async function submitComment(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const status = $('#commentStatus', form);
    const button = $('#commentSubmit', form);
    const name = $('#commentName', form).value.trim();
    const comment = $('#commentText', form).value.trim();
    const website = $('#commentWebsite', form).value.trim();
    const ratingEl = form.querySelector('input[name="rating"]:checked');
    const rating = Number(ratingEl ? ratingEl.value : 0);

    const setStatus = (message, type) => {
      if (!status) return;
      status.textContent = message;
      status.className = `form-status${type ? ' ' + type : ''}`;
    };

    if (website) {
      setStatus('Gracias. Tu comentario será revisado.', 'success');
      return;
    }
    if (Date.now() - state.formOpenedAt < 1800) {
      setStatus('Espera un momento antes de enviar.', 'error');
      return;
    }
    if (name.length < 2 || name.length > 80) {
      setStatus('Escribe tu nombre (2 a 80 caracteres).', 'error');
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setStatus('Selecciona una puntuación de 1 a 5 estrellas.', 'error');
      return;
    }
    if (comment.length < 5 || comment.length > 1000) {
      setStatus('El comentario debe tener entre 5 y 1000 caracteres.', 'error');
      return;
    }

    const product = state.currentProduct;
    if (!product) {
      setStatus('No hay un producto seleccionado.', 'error');
      return;
    }
    if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) {
      setStatus('El catálogo no está configurado. Inténtalo más tarde.', 'error');
      return;
    }

    if (button) {
      button.disabled = true;
      button.textContent = 'Enviando...';
    }
    setStatus('Enviando comentario...', '');

    try {
      const response = await fetch(`${CFG.supabaseUrl.replace(/\/+$/, '')}/rest/v1/reviews`, {
        method: 'POST',
        headers: {
          apikey: CFG.supabaseAnonKey,
          Authorization: `Bearer ${CFG.supabaseAnonKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({
          producto_id: product.id,
          nombre_usuario: name,
          rating,
          comentario: comment,
          approved: false
        })
      });

      if (!response.ok) {
        let detail = '';
        try { detail = await response.text(); } catch (error) { /* ignore */ }
        throw new Error(`HTTP ${response.status}${detail ? ': ' + detail.slice(0, 180) : ''}`);
      }

      form.reset();
      form.querySelectorAll('input[name="rating"]').forEach((input) => {
        input.checked = input.value === '5';
      });
      setStatus('Gracias. Tu comentario será revisado antes de publicarse.', 'success');
      showToast('Comentario enviado. Lo revisaremos pronto.');
    } catch (error) {
      console.error('Error al enviar comentario:', error);
      setStatus('No se pudo enviar. Comprueba tu conexión o inténtalo más tarde.', 'error');
      showToast('No se pudo enviar el comentario.', true);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Enviar comentario';
      }
    }
  }

  function readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.products)) return null;
      return data;
    } catch (error) {
      return null;
    }
  }

  function writeCache(products, reviews) {
    writeJson(CACHE_KEY, { ts: Date.now(), products, reviews });
  }

  function fetchWithTimeout(url, options, timeout = 8000) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeout);
    return fetch(url, { ...options, signal: controller.signal })
      .finally(() => window.clearTimeout(timer));
  }

  async function refreshData() {
    if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) {
      setCatalogStatus('El catálogo está usando datos de respaldo. Configura Supabase para actualizarlo.');
      return;
    }

    const base = CFG.supabaseUrl.replace(/\/+$/, '');
    const headers = {
      apikey: CFG.supabaseAnonKey,
      Authorization: `Bearer ${CFG.supabaseAnonKey}`
    };

    try {
      const [productsResponse, reviewsResponse] = await Promise.all([
        fetchWithTimeout(`${base}/rest/v1/productos?select=*&order=created_at.asc`, { headers }),
        fetchWithTimeout(`${base}/rest/v1/reviews?select=*&order=created_at.desc`, { headers })
      ]);

      if (!productsResponse.ok) throw new Error(`Productos HTTP ${productsResponse.status}`);
      if (!reviewsResponse.ok) throw new Error(`Reseñas HTTP ${reviewsResponse.status}`);

      const [productsData, reviewsData] = await Promise.all([
        productsResponse.json(),
        reviewsResponse.json()
      ]);

      if (!Array.isArray(productsData)) throw new Error('Respuesta de productos inválida');

      state.products = normalizeProducts(productsData);
      state.reviews = Array.isArray(reviewsData) ? reviewsData : [];
      writeCache(state.products, state.reviews);
      setCatalogStatus('');
      renderAll();
    } catch (error) {
      console.warn('No se pudo actualizar desde Supabase:', error);
      setCatalogStatus('No se pudo conectar con el catálogo. Mostrando la última información guardada.');
    }
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((error) => {
        console.warn('Service Worker no registrado:', error);
      });
    });
  }

  function init() {
    const year = $('#year');
    if (year) year.textContent = String(new Date().getFullYear());

    initMenu();
    initSearch();
    initFilters();
    initImageFallback();
    initDialog();
    registerServiceWorker();

    const cached = readCache();
    if (cached) {
      state.products = normalizeProducts(cached.products);
      state.reviews = Array.isArray(cached.reviews) ? cached.reviews : [];
    } else {
      state.products = normalizeProducts(FALLBACK.products);
      state.reviews = Array.isArray(FALLBACK.reviews) ? FALLBACK.reviews : [];
    }

    renderAll();
    refreshData();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
