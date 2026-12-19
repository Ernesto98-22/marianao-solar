/* =========================================================
   Marianao Solar Energy — administración
   Requiere: vendor/supabase-js + js/config.js
   ========================================================= */
(function () {
  'use strict';

  const CFG = window.MS_CONFIG || {};
  const CATEGORY_LABELS = {
    paneles: 'Paneles Solares',
    baterias: 'Baterías de Litio',
    inversores: 'Inversores',
    bicicletas: 'Bicicletas Eléctricas',
    motos: 'Motos Eléctricas',
    kits: 'Kits Solares',
    cables: 'Cables y Accesorios'
  };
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
  const GENERIC_LOGIN_ERROR = 'Correo o contraseña incorrectos.';
  const PERMISSION_ERROR = 'Esta cuenta no tiene permisos de administración.';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const state = {
    sb: null,
    products: [],
    reviews: [],
    editingId: null,
    currentImage: '',
    currentImageFull: '',
    selectedFile: null,
    objectUrl: '',
    saving: false,
    reviewFilter: ''
  };

  let toastTimer = null;

  function icon(name, extraClass = '') {
    return `<svg class="icon${extraClass ? ' ' + extraClass : ''}" aria-hidden="true"><use href="assets/icons.svg#i-${escapeHtml(name)}"></use></svg>`;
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
    return CATEGORY_LABELS[category] || String(category || 'Otros').replace(/[_-]+/g, ' ');
  }

  function placeholderFor(category) {
    return PLACEHOLDER_BY_CATEGORY[category] || PLACEHOLDER_DEFAULT;
  }

  function formatPrice(value) {
    const price = Number(value);
    if (!Number.isFinite(price)) return '—';
    return new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(price);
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

  function isApproved(review) {
    return review && (review.approved === true || review.approved === 'true');
  }

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
      const random = (Math.random() * 16) | 0;
      const value = char === 'x' ? random : (random & 0x3) | 0x8;
      return value.toString(16);
    });
  }

  function showToast(message, isError) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('error', !!isError);
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 4200);
  }

  function formatError(error) {
    if (!error) return 'Error desconocido.';
    if (typeof error === 'string') return error;
    return error.message || error.error_description || error.details || 'Error desconocido.';
  }

  function setLoginStatus(message, type) {
    const el = $('#loginStatus');
    if (!el) return;
    el.textContent = message || '';
    el.className = `form-status${type ? ' ' + type : ''}`;
  }

  function setProductStatus(message, type) {
    const el = $('#productStatus');
    if (!el) return;
    el.textContent = message || '';
    el.className = `form-status${type ? ' ' + type : ''}`;
  }

  function setProductsStatus(message, type) {
    const el = $('#productsStatus');
    if (!el) return;
    el.textContent = message || '';
    el.className = `form-status${type ? ' ' + type : ''}`;
  }

  function showLogin(message) {
    const loginView = $('#loginView');
    const adminView = $('#adminView');
    if (loginView) loginView.hidden = false;
    if (adminView) adminView.hidden = true;
    setLoginStatus(message || '', message ? 'error' : '');
    const password = $('#adminPassword');
    if (password) password.value = '';
  }

  function switchSection(section) {
    const products = $('#productsSection');
    const reviews = $('#reviewsSection');
    if (products) products.hidden = section !== 'products';
    if (reviews) reviews.hidden = section !== 'reviews';
    $$('.admin-tab').forEach((button) => {
      const active = button.dataset.section === section;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function bindEvents() {
    const loginForm = $('#loginForm');
    if (loginForm) loginForm.addEventListener('submit', login);

    const logoutBtn = $('#logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', logout);

    const tabs = $('#adminTabs') || document;
    if (tabs) {
      tabs.addEventListener('click', (event) => {
        const button = event.target.closest('.admin-tab');
        if (button) switchSection(button.dataset.section);
      });
    }

    const addProductBtn = $('#addProductBtn');
    if (addProductBtn) addProductBtn.addEventListener('click', () => openProductDialog(null));

    const adminSearch = $('#adminSearch');
    if (adminSearch) adminSearch.addEventListener('input', renderProducts);

    const productsTable = $('#productsTableBody');
    if (productsTable) {
      productsTable.addEventListener('click', (event) => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        const id = button.dataset.id;
        if (button.dataset.action === 'edit') openProductDialog(id);
        if (button.dataset.action === 'delete') deleteProduct(id);
      });
    }

    ['pendingReviews', 'approvedReviews'].forEach((id) => {
      const list = document.getElementById(id);
      if (!list) return;
      list.addEventListener('click', (event) => {
        const button = event.target.closest('[data-review-action]');
        if (!button) return;
        const action = button.dataset.reviewAction;
        const reviewId = button.dataset.id;
        if (action === 'approve') approveReview(reviewId);
        if (action === 'delete') deleteReview(reviewId);
      });
    });

    const productDialog = $('#productDialog');
    const closeBtn = $('#closeProductDialog');
    const cancelBtn = $('#cancelProduct');
    const closeDialog = () => {
      if (!productDialog) return;
      if (typeof productDialog.close === 'function') productDialog.close();
      else productDialog.removeAttribute('open');
    };
    if (closeBtn) closeBtn.addEventListener('click', closeDialog);
    if (cancelBtn) cancelBtn.addEventListener('click', closeDialog);
    if (productDialog) {
      productDialog.addEventListener('click', (event) => {
        if (event.target === productDialog) closeDialog();
      });
      productDialog.addEventListener('close', cleanupProductDialog);
    }

    const productForm = $('#productForm');
    if (productForm) productForm.addEventListener('submit', saveProduct);

    const fileInput = $('#prodImagen');
    if (fileInput) fileInput.addEventListener('change', handleFileSelection);

    const removeImage = $('#prodRemoveImage');
    if (removeImage) {
      removeImage.addEventListener('change', () => {
        if (removeImage.checked) {
          clearSelectedFile();
          const preview = $('#imagePreview');
          if (preview) preview.src = placeholderFor($('#prodCategoria')?.value || '');
          $('#prodImagen') && ($('#prodImagen').value = '');
        } else {
          updateImagePreview();
        }
      });
    }

    const category = $('#prodCategoria');
    if (category) {
      category.addEventListener('change', () => {
        if (!state.selectedFile && !state.currentImage) updateImagePreview();
      });
    }
  }

  function cleanupProductDialog() {
    clearObjectUrl();
    state.selectedFile = null;
    state.editingId = null;
    state.currentImage = '';
    state.currentImageFull = '';
    const fileInput = $('#prodImagen');
    if (fileInput) fileInput.value = '';
    const remove = $('#prodRemoveImage');
    if (remove) remove.checked = false;
    setProductStatus('', '');
  }

  function clearSelectedFile() {
    state.selectedFile = null;
    const fileInput = $('#prodImagen');
    if (fileInput) fileInput.value = '';
    clearObjectUrl();
  }

  function clearObjectUrl() {
    if (state.objectUrl) {
      URL.revokeObjectURL(state.objectUrl);
      state.objectUrl = '';
    }
  }

  function updateImagePreview() {
    const preview = $('#imagePreview');
    if (!preview) return;
    if (state.selectedFile && state.objectUrl) {
      preview.src = state.objectUrl;
      return;
    }
    const category = $('#prodCategoria')?.value || '';
    if (state.currentImage) {
      preview.src = safeUrl(state.currentImage) || placeholderFor(category);
    } else {
      preview.src = placeholderFor(category);
    }
  }

  function handleFileSelection(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setProductStatus('Usa una imagen JPG, PNG o WebP.', 'error');
      event.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setProductStatus('La imagen es demasiado grande (máximo 10 MB).', 'error');
      event.target.value = '';
      return;
    }

    clearObjectUrl();
    state.selectedFile = file;
    state.objectUrl = URL.createObjectURL(file);
    const remove = $('#prodRemoveImage');
    if (remove) {
      remove.checked = false;
      remove.disabled = false;
    }
    setProductStatus('Imagen seleccionada. Se comprimirá al guardar.', '');
    updateImagePreview();
  }

  function compressImage(file, maxWidth, quality) {
    return new Promise(async (resolve, reject) => {
      let source;
      try {
        if ('createImageBitmap' in window) {
          source = await createImageBitmap(file);
        } else {
          source = await new Promise((res, rej) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => { URL.revokeObjectURL(url); res(img); };
            img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la imagen.')); };
            img.src = url;
          });
        }

        const width = source.width || source.naturalWidth;
        const height = source.height || source.naturalHeight;
        const scale = Math.min(1, maxWidth / width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('No se pudo procesar la imagen.');
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        if (source.close) source.close();

        const toBlob = (type, q) => new Promise((res) => canvas.toBlob(res, type, q));
        let blob = await toBlob('image/webp', quality);
        if (!blob) blob = await toBlob('image/jpeg', quality);
        if (!blob) throw new Error('No se pudo comprimir la imagen.');
        resolve(blob);
      } catch (error) {
        reject(error);
      }
    });
  }

  function formatStorageError(error) {
    const message = formatError(error);
    if (/bucket/i.test(message) || /not found/i.test(message)) {
      return 'No se encontró el bucket "productos". Ejecuta 01_migration.sql en Supabase.';
    }
    if (/row-level security|permission denied|not authorized/i.test(message)) {
      return 'Sin permiso para subir la imagen. Revisa las políticas de Storage.';
    }
    return message;
  }

  async function uploadProductImages(file, productId) {
    setProductStatus('Comprimiendo y subiendo imagen...', '');
    const fullBlob = await compressImage(file, 1100, 0.8);
    const thumbBlob = await compressImage(file, 520, 0.72);
    const stamp = Date.now();
    const ext = fullBlob.type === 'image/webp' ? 'webp' : 'jpg';
    const fullPath = `productos/${productId}-${stamp}-full.${ext}`;
    const thumbPath = `productos/${productId}-${stamp}-thumb.${ext}`;

    const fullUpload = await state.sb.storage.from('productos').upload(fullPath, fullBlob, {
      cacheControl: '31536000',
      contentType: fullBlob.type,
      upsert: false
    });
    if (fullUpload.error) throw new Error(formatStorageError(fullUpload.error));

    let thumbUrl = '';
    const thumbUpload = await state.sb.storage.from('productos').upload(thumbPath, thumbBlob, {
      cacheControl: '31536000',
      contentType: thumbBlob.type,
      upsert: false
    });
    if (thumbUpload.error) {
      console.warn('No se pudo subir miniatura:', thumbUpload.error);
    }

    const fullUrl = state.sb.storage.from('productos').getPublicUrl(fullPath).data.publicUrl;
    if (!thumbUpload.error) {
      thumbUrl = state.sb.storage.from('productos').getPublicUrl(thumbPath).data.publicUrl;
    } else {
      thumbUrl = fullUrl;
    }
    return { fullUrl, thumbUrl };
  }

  async function verifyAdmin(session) {
    try {
      const { data, error } = await state.sb.rpc('is_admin');
      if (!error && data === true) return true;
    } catch (error) {
      console.warn('No se pudo usar is_admin(); se usa admin_emails:', error);
    }
    try {
      const { data, error } = await state.sb
        .from('admin_emails')
        .select('email')
        .eq('email', session.user.email)
        .maybeSingle();
      return !error && !!data;
    } catch (error) {
      console.error('Error comprobando admin_emails:', error);
      return false;
    }
  }

  async function enterAdmin(session) {
    const allowed = await verifyAdmin(session);
    if (!allowed) return false;

    const loginView = $('#loginView');
    const adminView = $('#adminView');
    if (loginView) loginView.hidden = true;
    if (adminView) adminView.hidden = false;
    const userEmail = $('#userEmail');
    if (userEmail) userEmail.textContent = session.user.email || 'Administrador';
    switchSection('products');
    await loadAll();
    return true;
  }

  async function login(event) {
    event.preventDefault();
    const email = $('#adminEmail')?.value.trim() || '';
    const password = $('#adminPassword')?.value || '';
    const button = $('#loginBtn');
    setLoginStatus('', '');

    if (!email || !password) {
      setLoginStatus('Completa el correo y la contraseña.', 'error');
      return;
    }
    if (!state.sb) {
      setLoginStatus('Supabase no está configurado. Revisa js/config.js.', 'error');
      return;
    }

    if (button) {
      button.disabled = true;
      button.textContent = 'Entrando...';
    }

    try {
      const { data, error } = await state.sb.auth.signInWithPassword({ email, password });
      if (error) {
        console.error('Error de login:', error);
        setLoginStatus(/invalid login/i.test(error.message) ? GENERIC_LOGIN_ERROR : error.message, 'error');
        return;
      }
      if (!data.session) {
        setLoginStatus('No se pudo iniciar la sesión.', 'error');
        return;
      }
      const allowed = await enterAdmin(data.session);
      if (!allowed) {
        await state.sb.auth.signOut();
        setLoginStatus(PERMISSION_ERROR, 'error');
      }
    } catch (error) {
      console.error('Error inesperado de login:', error);
      setLoginStatus('No se pudo iniciar sesión. Revisa tu conexión.', 'error');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Entrar';
      }
    }
  }

  async function logout() {
    if (state.sb) await state.sb.auth.signOut();
    showLogin();
  }

  async function loadAll() {
    if (!state.sb) return;
    setProductsStatus('', '');
    try {
      const [productsResult, reviewsResult] = await Promise.all([
        state.sb.from('productos').select('*').order('created_at', { ascending: true }),
        state.sb.from('reviews').select('*').order('created_at', { ascending: false })
      ]);

      if (productsResult.error) throw productsResult.error;
      if (reviewsResult.error) throw reviewsResult.error;

      state.products = Array.isArray(productsResult.data) ? productsResult.data : [];
      state.reviews = Array.isArray(reviewsResult.data) ? reviewsResult.data : [];
      renderStats();
      renderProducts();
      renderReviews();
    } catch (error) {
      console.error('Error cargando datos:', error);
      setProductsStatus('No se pudieron cargar los datos: ' + formatError(error), 'error');
      showToast('No se pudieron cargar los datos.', true);
    }
  }

  function renderStats() {
    const products = state.products;
    const pending = state.reviews.filter((review) => !isApproved(review)).length;
    const available = products.filter((product) => product.activo !== false && product.disponible !== false).length;
    $('#statProducts').textContent = String(products.length);
    $('#statAvailable').textContent = String(available);
    $('#statPending').textContent = String(pending);
  }

  function renderProducts() {
    const tbody = $('#productsTableBody');
    const empty = $('#productsEmpty');
    if (!tbody) return;
    const query = ($('#adminSearch')?.value || '').trim().toLowerCase();
    const products = state.products.filter((product) => {
      if (!query) return true;
      return [product.nombre, product.categoria, categoryLabel(product.categoria)]
        .join(' ').toLowerCase().includes(query);
    });

    tbody.innerHTML = products.map((product) => {
      const image = safeUrl(product.imagen_thumb_url || product.imagen_url) || placeholderFor(product.categoria);
      const status = product.activo === false
        ? '<span class="status-pill hidden">Oculto</span>'
        : product.disponible === false
          ? '<span class="status-pill sold">Agotado</span>'
          : '<span class="status-pill ok">Disponible</span>';
      return `
        <tr>
          <td>
            <div class="prod-cell">
              <img src="${escapeHtml(image)}" alt="" width="58" height="44" loading="lazy">
              <span class="prod-name">${escapeHtml(product.nombre)}</span>
            </div>
          </td>
          <td>${escapeHtml(categoryLabel(product.categoria))}</td>
          <td>$${formatPrice(product.precio)}</td>
          <td>${status}</td>
          <td>
            <div class="action-group">
              <button class="icon-btn" type="button" data-action="edit" data-id="${escapeHtml(product.id)}" aria-label="Editar ${escapeHtml(product.nombre)}">
                ${icon('pencil')}
              </button>
              <button class="icon-btn danger" type="button" data-action="delete" data-id="${escapeHtml(product.id)}" aria-label="Eliminar ${escapeHtml(product.nombre)}">
                ${icon('trash-2')}
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    if (empty) empty.hidden = products.length > 0;
  }

  function openProductDialog(id) {
    const product = id ? state.products.find((item) => String(item.id) === String(id)) : null;
    if (id && !product) {
      showToast('No se encontró el producto.', true);
      return;
    }
    const dialog = $('#productDialog');
    if (!dialog) return;

    cleanupProductDialog();
    state.editingId = product ? product.id : null;
    state.currentImage = product ? safeUrl(product.imagen_thumb_url || product.imagen_url) : '';
    state.currentImageFull = product ? safeUrl(product.imagen_url) : '';

    $('#productModalTitle').textContent = product ? 'Editar producto' : 'Agregar producto';
    $('#prodId').value = product ? product.id : '';
    $('#prodNombre').value = product ? product.nombre || '' : '';
    $('#prodCategoria').value = product ? product.categoria || 'paneles' : 'paneles';
    $('#prodPrecio').value = product ? product.precio ?? '' : '';
    $('#prodDescripcion').value = product ? product.descripcion || '' : '';
    $('#prodDisponible').checked = product ? product.disponible !== false : true;
    $('#prodActivo').checked = product ? product.activo !== false : true;

    const remove = $('#prodRemoveImage');
    if (remove) {
      remove.checked = false;
      remove.disabled = !state.currentImage;
    }

    updateImagePreview();
    setProductStatus('', '');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    $('#prodNombre')?.focus();
  }

  async function saveProduct(event) {
    event.preventDefault();
    if (state.saving || !state.sb) return;

    const name = $('#prodNombre')?.value.trim() || '';
    const category = $('#prodCategoria')?.value || '';
    const rawPrice = $('#prodPrecio')?.value || '';
    const price = Number(rawPrice);
    const description = $('#prodDescripcion')?.value.trim() || '';
    const available = $('#prodDisponible')?.checked !== false;
    const active = $('#prodActivo')?.checked !== false;
    const removeImage = $('#prodRemoveImage')?.checked === true;
    const button = $('#saveProduct');

    if (name.length < 2) {
      setProductStatus('Escribe el nombre del producto.', 'error');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setProductStatus('Escribe un precio válido.', 'error');
      return;
    }
    if (!category) {
      setProductStatus('Selecciona una categoría.', 'error');
      return;
    }

    const editingId = state.editingId;
    const productId = editingId || uuid();
    let imageUrl = state.currentImageFull || null;
    let thumbUrl = state.currentImage || state.currentImageFull || null;

    if (removeImage) {
      imageUrl = null;
      thumbUrl = null;
    }

    state.saving = true;
    if (button) {
      button.disabled = true;
      button.textContent = 'Guardando...';
    }
    setProductStatus('', '');

    try {
      if (state.selectedFile) {
        const uploaded = await uploadProductImages(state.selectedFile, productId);
        imageUrl = uploaded.fullUrl;
        thumbUrl = uploaded.thumbUrl;
      }

      const payload = {
        nombre: name,
        categoria: category,
        precio: price,
        descripcion: description,
        imagen_url: imageUrl,
        imagen_thumb_url: thumbUrl,
        disponible: available,
        activo: active
      };

      let result;
      if (editingId) {
        result = await state.sb.from('productos').update(payload).eq('id', editingId);
      } else {
        result = await state.sb.from('productos').insert([{ id: productId, ...payload }]);
      }
      if (result.error) throw result.error;

      const dialog = $('#productDialog');
      if (dialog) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
      showToast(editingId ? 'Producto actualizado.' : 'Producto agregado.');
      await loadAll();
    } catch (error) {
      console.error('Error guardando producto:', error);
      setProductStatus('No se pudo guardar: ' + formatError(error), 'error');
      showToast('No se pudo guardar el producto.', true);
    } finally {
      state.saving = false;
      if (button) {
        button.disabled = false;
        button.textContent = 'Guardar';
      }
    }
  }

  async function deleteProduct(id) {
    const product = state.products.find((item) => String(item.id) === String(id));
    if (!product) return;
    if (!confirm(`¿Eliminar "${product.nombre}"? También se eliminarán sus comentarios.`)) return;

    try {
      const { error } = await state.sb.from('productos').delete().eq('id', id);
      if (error) throw error;
      showToast('Producto eliminado.');
      await loadAll();
    } catch (error) {
      console.error('Error eliminando producto:', error);
      showToast('No se pudo eliminar: ' + formatError(error), true);
    }
  }

  function productName(productId) {
    if (!productId) return 'General';
    const product = state.products.find((item) => String(item.id) === String(productId));
    return product ? product.nombre : 'Producto eliminado';
  }

  function renderReview(review, approved) {
    return `
      <article class="review-item">
        <div class="review-head">
          <div class="review-meta">
            <span class="review-product">${escapeHtml(productName(review.producto_id))}</span>
            <span class="review-name">${escapeHtml(review.nombre_usuario || 'Cliente')}</span>
            <span class="review-date">${escapeHtml(formatDate(review.created_at))}</span>
          </div>
          <div class="review-stars" aria-label="${Number(review.rating) || 0} de 5 estrellas">${stars(review.rating)}</div>
        </div>
        <p class="review-text">${escapeHtml(review.comentario)}</p>
        <div class="review-actions">
          ${approved ? '' : `<button class="btn btn-primary btn-small" type="button" data-review-action="approve" data-id="${escapeHtml(review.id)}">${icon('check')} Aprobar</button>`}
          <button class="btn btn-outline btn-small" type="button" data-review-action="delete" data-id="${escapeHtml(review.id)}">${icon('trash-2')} Eliminar</button>
        </div>
      </article>
    `;
  }

  function renderReviews() {
    const pending = state.reviews.filter((review) => !isApproved(review));
    const approved = state.reviews.filter(isApproved);
    const pendingList = $('#pendingReviews');
    const approvedList = $('#approvedReviews');
    if (pendingList) pendingList.innerHTML = pending.map((review) => renderReview(review, false)).join('');
    if (approvedList) approvedList.innerHTML = approved.map((review) => renderReview(review, true)).join('');
    if ($('#pendingEmpty')) $('#pendingEmpty').hidden = pending.length > 0;
    if ($('#approvedEmpty')) $('#approvedEmpty').hidden = approved.length > 0;
  }

  async function approveReview(id) {
    try {
      const { error } = await state.sb.from('reviews').update({ approved: true }).eq('id', id);
      if (error) throw error;
      showToast('Comentario aprobado.');
      await loadAll();
    } catch (error) {
      console.error('Error aprobando comentario:', error);
      showToast('No se pudo aprobar: ' + formatError(error), true);
    }
  }

  async function deleteReview(id) {
    if (!confirm('¿Eliminar este comentario?')) return;
    try {
      const { error } = await state.sb.from('reviews').delete().eq('id', id);
      if (error) throw error;
      showToast('Comentario eliminado.');
      await loadAll();
    } catch (error) {
      console.error('Error eliminando comentario:', error);
      showToast('No se pudo eliminar: ' + formatError(error), true);
    }
  }

  async function init() {
    if (!window.supabase) {
      setLoginStatus('No se pudo cargar Supabase. Revisa vendor/supabase-js.min.js.', 'error');
      return;
    }
    if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) {
      setLoginStatus('Falta configurar Supabase en js/config.js.', 'error');
      return;
    }

    state.sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    bindEvents();

    state.sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && !$('#adminView')?.hidden) showLogin();
    });

    const { data, error } = await state.sb.auth.getSession();
    if (error) {
      setLoginStatus('No se pudo comprobar la sesión: ' + formatError(error), 'error');
      return;
    }
    if (data && data.session) {
      const allowed = await enterAdmin(data.session);
      if (!allowed) {
        await state.sb.auth.signOut();
        showLogin(PERMISSION_ERROR);
      }
    } else {
      showLogin();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
