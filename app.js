/**
 * Сладкая полка — логика приложения
 * - Показывает рецепты из Supabase (или демо-данные, если Supabase не настроен)
 * - Позволяет добавить рецепт: фото в Storage, запись в таблицу recipes
 * - Проверка размера фото: до 5 МБ (клиентская валидация)
 */

(() => {
  'use strict';

  // ==================== Конфигурация ====================
  const CONFIG = window.APP_CONFIG || {};
  const SUPABASE_URL = (CONFIG.SUPABASE_URL || '').trim();
  const SUPABASE_ANON_KEY = (CONFIG.SUPABASE_ANON_KEY || '').trim();
  const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 МБ
  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const BUCKET_NAME = 'recipe-images';
  const TABLE_NAME = 'recipes';

  const isConfigured = Boolean(
    SUPABASE_URL &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_URL.includes('YOUR_PROJECT_ID') &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_PUBLIC_KEY')
  );

  const supabase = (isConfigured && window.supabase)
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

  // ==================== Демо-данные (показываются без Supabase) ====================
  const SAMPLE_RECIPES = [
    {
      id: 'sample-1',
      title: 'Медовик с кремом',
      category: 'Торты',
      ingredients: 'Мёд — 100 г\nСахар — 150 г\nСливочное масло — 80 г\nЯйца — 2 шт.\nСода — 1 ч. л.\nМука — 400 г\nСметана 20% — 600 г\nСахарная пудра — 120 г',
      steps: '1. В кастрюле нагрейте мёд, сахар и масло до растворения. Снимите с огня, добавьте соду и размешайте.\n2. Вбейте яйца, всыпьте муку и замесите мягкое тесто. Разделите на 6-8 частей.\n3. Раскатайте коржи и выпекайте при 180°C по 5-7 минут до золотистого цвета.\n4. Взбейте сметану с сахарной пудрой до густого крема.\n5. Соберите торт, смазывая коржи кремом. Дайте пропитаться в холодильнике 6-8 часов.',
      image_url: 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=1200&q=80',
      created_at: '2026-04-01T10:00:00Z',
      isSample: true
    },
    {
      id: 'sample-2',
      title: 'Лимонные кексы с глазурью',
      category: 'Кексы',
      ingredients: 'Мука — 220 г\nСахар — 160 г\nЯйца — 2 шт.\nСливочное масло — 120 г\nЙогурт — 100 г\nЛимон — 1 шт. (цедра и сок)\nРазрыхлитель — 1,5 ч. л.\nСахарная пудра — 100 г (для глазури)',
      steps: '1. Разогрейте духовку до 180°C. Подготовьте формочки для кексов.\n2. Взбейте мягкое масло с сахаром и цедрой лимона до пышности.\n3. Добавьте яйца по одному, затем йогурт и сок половины лимона.\n4. Вмешайте муку с разрыхлителем. Разложите тесто по формочкам.\n5. Выпекайте 20-25 минут. Остывшие кексы полейте глазурью из пудры и лимонного сока.',
      image_url: 'https://images.unsplash.com/photo-1614707267537-b85aaf00c4b7?auto=format&fit=crop&w=1200&q=80',
      created_at: '2026-04-05T10:00:00Z',
      isSample: true
    },
    {
      id: 'sample-3',
      title: 'Овсяное печенье с шоколадом',
      category: 'Печенье',
      ingredients: 'Овсяные хлопья — 150 г\nМука — 120 г\nСливочное масло — 110 г\nСахар — 100 г\nЯйцо — 1 шт.\nШоколад — 100 г\nРазрыхлитель — 0,5 ч. л.\nЩепотка соли',
      steps: '1. Разогрейте духовку до 180°C и застелите противень пергаментом.\n2. Смешайте мягкое масло с сахаром, добавьте яйцо.\n3. Всыпьте овсяные хлопья, муку, разрыхлитель и соль. Перемешайте.\n4. Добавьте рубленый шоколад. Сформируйте небольшие шарики и слегка прижмите.\n5. Выпекайте 12-15 минут до румяных краёв. Дайте печенью остыть на решётке.',
      image_url: 'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=1200&q=80',
      created_at: '2026-04-08T10:00:00Z',
      isSample: true
    }
  ];

  // ==================== Состояние ====================
  const state = {
    recipes: [],
    activeCategory: 'all',
    isLoading: false,
    isSubmitting: false
  };

  // ==================== DOM ====================
  const $ = (id) => document.getElementById(id);
  const recipesGrid = $('recipesGrid');
  const recipeCount = $('recipeCount');
  const configNotice = $('configNotice');
  const filterButtons = Array.from(document.querySelectorAll('.filter-btn'));

  // Modals
  const recipeModal = $('recipeModal');
  const recipeModalBackdrop = $('recipeModalBackdrop');
  const recipeModalClose = $('recipeModalClose');
  const recipeModalBody = $('recipeModalBody');

  const addModal = $('addModal');
  const addModalBackdrop = $('addModalBackdrop');
  const addModalClose = $('addModalClose');
  const addModalCancel = $('addModalCancel');
  const openFormBtn = $('openFormBtn');
  const heroAddBtn = $('heroAddBtn');

  // Form
  const recipeForm = $('recipeForm');
  const titleInput = $('recipeTitle');
  const categoryInput = $('recipeCategory');
  const ingredientsInput = $('recipeIngredients');
  const stepsInput = $('recipeSteps');
  const photoInput = $('recipePhoto');
  const fileDrop = $('fileDrop');
  const filePreview = $('filePreview');
  const filePreviewImg = $('filePreviewImg');
  const filePreviewName = $('filePreviewName');
  const fileRemove = $('fileRemove');
  const formFeedback = $('formFeedback');
  const submitRecipeBtn = $('submitRecipeBtn');
  const toastEl = $('toast');

  // ==================== Утилиты ====================
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeLines(text) {
    return String(text || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function formatDate(isoString) {
    if (!isoString) return '';
    try {
      const date = new Date(isoString);
      return new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(date);
    } catch (e) {
      return '';
    }
  }

  function pluralizeRecipes(n) {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return n + ' рецепт';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return n + ' рецепта';
    return n + ' рецептов';
  }

  function getCategoryEmoji(category) {
    const map = { 'Торты': '🍰', 'Кексы': '🧁', 'Печенье': '🍪' };
    return map[category] || '🍰';
  }

  function getExcerpt(text, maxLen) {
    const plain = String(text || '').replace(/\s+/g, ' ').trim();
    if (plain.length <= maxLen) return plain;
    return plain.slice(0, maxLen).trim() + '…';
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => {
      toastEl.classList.remove('show');
    }, 3200);
  }

  function setFeedback(message, type) {
    formFeedback.textContent = message;
    formFeedback.className = 'form-feedback show ' + (type || 'info');
  }

  function clearFeedback() {
    formFeedback.textContent = '';
    formFeedback.className = 'form-feedback';
  }

  function setSubmitting(isSubmitting) {
    state.isSubmitting = isSubmitting;
    submitRecipeBtn.disabled = isSubmitting;
    submitRecipeBtn.querySelector('.btn-label').textContent = isSubmitting ? 'Сохраняем…' : 'Сохранить рецепт';
  }

  function isSafeImageUrl(url) {
    if (typeof url !== 'string') return false;
    if (url.startsWith('https://')) return true;
    if (url.startsWith('http://localhost')) return true;
    if (url.startsWith('http://127.0.0.1')) return true;
    return false;
  }

  // ==================== Рендер ====================
  function getVisibleRecipes() {
    if (state.activeCategory === 'all') return state.recipes;
    return state.recipes.filter((r) => r.category === state.activeCategory);
  }

  function updateCount() {
    const visible = getVisibleRecipes();
    recipeCount.textContent = pluralizeRecipes(visible.length);
  }

  function renderRecipes() {
    const visible = getVisibleRecipes();
    updateCount();

    if (visible.length === 0) {
      const emptyMsg = state.activeCategory === 'all'
        ? 'Пока здесь пусто. Нажмите «Добавить рецепт», чтобы поделиться первым.'
        : 'В этой категории пока нет рецептов. Будьте первой, кто добавит!';

      recipesGrid.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon" aria-hidden="true">🥣</span>
          <p class="empty-title">Пока пусто</p>
          <p class="empty-text">${escapeHtml(emptyMsg)}</p>
        </div>
      `;
      return;
    }

    recipesGrid.innerHTML = visible.map((recipe) => {
      const title = escapeHtml(recipe.title);
      const category = escapeHtml(recipe.category);
      const emoji = getCategoryEmoji(recipe.category);
      const excerpt = escapeHtml(getExcerpt(recipe.ingredients, 90));
      const date = formatDate(recipe.created_at);
      const imageUrl = isSafeImageUrl(recipe.image_url) ? escapeHtml(recipe.image_url) : '';
      const fallback = 'https://images.unsplash.com/photo-1486427944299-d1955d23e34d?auto=format&fit=crop&w=1200&q=80';

      return `
        <article class="recipe-card" data-id="${escapeHtml(String(recipe.id))}" tabindex="0" role="button" aria-label="Открыть рецепт: ${title}">
          <div class="card-media">
            <img src="${imageUrl || fallback}" alt="${title}" loading="lazy" onerror="this.onerror=null;this.src='${fallback}';">
            <span class="card-badge"><span aria-hidden="true">${emoji}</span> ${category}</span>
          </div>
          <div class="card-body">
            <h3 class="card-title">${title}</h3>
            <p class="card-excerpt">${excerpt}</p>
            <div class="card-footer">
              <span class="card-meta">${date ? escapeHtml(date) : 'Рецепт'}</span>
              <span class="card-more">Смотреть <span aria-hidden="true">→</span></span>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderRecipeDetail(recipe) {
    const title = escapeHtml(recipe.title);
    const category = escapeHtml(recipe.category);
    const emoji = getCategoryEmoji(recipe.category);
    const imageUrl = isSafeImageUrl(recipe.image_url) ? escapeHtml(recipe.image_url) : '';
    const fallback = 'https://images.unsplash.com/photo-1486427944299-d1955d23e34d?auto=format&fit=crop&w=1200&q=80';
    const date = formatDate(recipe.created_at);

    const ingredients = normalizeLines(recipe.ingredients);
    const steps = normalizeLines(recipe.steps)
      .map((s) => s.replace(/^\s*\d+[\.\)\-]\s*/, '').trim())
      .filter(Boolean);

    const ingredientsHtml = ingredients.length
      ? ingredients.map((item) => `<li>${escapeHtml(item)}</li>`).join('')
      : '<li>Ингредиенты не указаны.</li>';

    const stepsHtml = steps.length
      ? steps.map((step) => `<li><span>${escapeHtml(step)}</span></li>`).join('')
      : '<li><span>Шаги не указаны.</span></li>';

    recipeModalBody.innerHTML = `
      <div class="recipe-detail">
        <div class="recipe-detail-media">
          <img src="${imageUrl || fallback}" alt="${title}" onerror="this.onerror=null;this.src='${fallback}';">
        </div>
        <div class="recipe-detail-top">
          <p class="recipe-detail-category"><span aria-hidden="true">${emoji}</span> ${category}</p>
          <h2 class="recipe-detail-title" id="recipeModalTitle">${title}</h2>
        </div>
        <div class="recipe-detail-grid">
          <div class="detail-block">
            <h3 class="detail-block-title">Ингредиенты</h3>
            <ul class="ingredients-list">${ingredientsHtml}</ul>
          </div>
          <div class="detail-block">
            <h3 class="detail-block-title">Приготовление</h3>
            <ol class="steps-list">${stepsHtml}</ol>
          </div>
        </div>
        ${date ? `<p class="detail-note">Добавлено: ${escapeHtml(date)}${recipe.isSample ? ' · пример рецепта' : ''}</p>` : (recipe.isSample ? '<p class="detail-note">Пример рецепта для демонстрации.</p>' : '')}
      </div>
    `;
  }

  // ==================== Модальные окна ====================
  let lastFocusedElement = null;

  function openModal(modalEl) {
    lastFocusedElement = document.activeElement;
    modalEl.classList.add('open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    // Фокус на первый интерактивный элемент
    window.requestAnimationFrame(() => {
      const focusable = modalEl.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (focusable) focusable.focus();
    });
  }

  function closeModal(modalEl) {
    modalEl.classList.remove('open');
    modalEl.setAttribute('aria-hidden', 'true');

    // Разблокируем скролл только если нет других открытых модалок
    if (!document.querySelector('.modal.open')) {
      document.body.style.overflow = '';
    }

    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
  }

  function openRecipeModal(recipeId) {
    const recipe = state.recipes.find((r) => String(r.id) === String(recipeId));
    if (!recipe) return;
    renderRecipeDetail(recipe);
    openModal(recipeModal);
  }

  function closeRecipeModal() {
    closeModal(recipeModal);
  }

  function openAddModal() {
    clearFeedback();
    openModal(addModal);
  }

  function closeAddModal() {
    if (state.isSubmitting) return; // не закрываем во время отправки
    closeModal(addModal);
  }

  // Закрытие по Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (addModal.classList.contains('open')) closeAddModal();
      if (recipeModal.classList.contains('open')) closeRecipeModal();
    }
  });

  // ==================== Данные ====================
  async function loadRecipes() {
    state.isLoading = true;
    recipesGrid.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon" aria-hidden="true">🍰</span>
        <p class="empty-title">Загружаем рецепты…</p>
        <p class="empty-text">Секундочку, достаём самое вкусное.</p>
      </div>
    `;

    // Если Supabase не настроен — показываем демо
    if (!supabase) {
      state.recipes = [...SAMPLE_RECIPES];
      configNotice.classList.add('show');
      state.isLoading = false;
      renderRecipes();
      return;
    }

    configNotice.classList.remove('show');

    try {
      const { data, error } = await supabase
        .from(TABLE_NAME)
        .select('id, title, category, ingredients, steps, image_url, created_at')
        .order('created_at', { ascending: false });

      if (error) throw error;

      state.recipes = Array.isArray(data) ? data : [];
      state.isLoading = false;
      renderRecipes();
    } catch (err) {
      console.error('Ошибка загрузки рецептов:', err);
      state.recipes = [];
      state.isLoading = false;
      recipesGrid.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon" aria-hidden="true">🌧️</span>
          <p class="empty-title">Не удалось загрузить рецепты</p>
          <p class="empty-text">Проверьте подключение к Supabase (URL/ключ) и настройки таблицы. Подробности в консоли браузера.</p>
        </div>
      `;
      updateCount();
    }
  }

  // ==================== Добавление рецепта ====================
  function getSelectedFile() {
    return photoInput.files && photoInput.files[0] ? photoInput.files[0] : null;
  }

  function clearFile() {
    photoInput.value = '';
    filePreview.classList.remove('show');
    filePreviewImg.src = '';
    filePreviewName.textContent = '';
    fileDrop.style.display = '';
  }

  function showFilePreview(file) {
    if (!file) {
      clearFile();
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      filePreviewImg.src = String(e.target.result || '');
    };
    reader.readAsDataURL(file);
    filePreviewName.textContent = `${file.name} (${formatBytes(file.size)})`;
    filePreview.classList.add('show');
    fileDrop.style.display = 'none';
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return bytes + ' Б';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' КБ';
    return (bytes / (1024 * 1024)).toFixed(2) + ' МБ';
  }

  function validateFile(file) {
    if (!file) {
      return 'Пожалуйста, добавьте фото готовой выпечки.';
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return 'Поддерживаются только изображения: JPG, PNG, WebP или GIF.';
    }
    if (file.size > MAX_FILE_SIZE) {
      return `Фото слишком большое (${formatBytes(file.size)}). Максимальный размер — 5 МБ.`;
    }
    if (file.size === 0) {
      return 'Файл пустой. Выберите другое фото.';
    }
    return '';
  }

  function validateForm() {
    const title = titleInput.value.trim();
    const category = categoryInput.value.trim();
    const ingredients = ingredientsInput.value.trim();
    const steps = stepsInput.value.trim();
    const file = getSelectedFile();

    if (!title) return { ok: false, message: 'Введите название рецепта.', field: titleInput };
    if (title.length < 2) return { ok: false, message: 'Название слишком короткое.', field: titleInput };
    if (!category) return { ok: false, message: 'Выберите категорию.', field: categoryInput };
    if (!['Торты', 'Кексы', 'Печенье'].includes(category)) {
      return { ok: false, message: 'Выберите категорию из списка.', field: categoryInput };
    }
    if (!ingredients) return { ok: false, message: 'Добавьте ингредиенты.', field: ingredientsInput };
    if (normalizeLines(ingredients).length < 2) {
      return { ok: false, message: 'Укажите хотя бы пару ингредиентов (каждый с новой строки).', field: ingredientsInput };
    }
    if (!steps) return { ok: false, message: 'Опишите шаги приготовления.', field: stepsInput };
    if (normalizeLines(steps).length < 2) {
      return { ok: false, message: 'Опишите хотя бы 2 шага приготовления.', field: stepsInput };
    }

    const fileError = validateFile(file);
    if (fileError) return { ok: false, message: fileError, field: photoInput };

    return {
      ok: true,
      data: { title, category, ingredients, steps, file }
    };
  }

  function makeFileName(file) {
    const extFromName = (file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const typeExtMap = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif'
    };
    const ext = typeExtMap[file.type] || extFromName || 'jpg';
    const random = (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : String(Date.now()) + '-' + Math.random().toString(16).slice(2);
    return `${Date.now()}-${random}.${ext}`;
  }

  async function uploadPhoto(file) {
    const fileName = makeFileName(file);
    const filePath = `recipes/${fileName}`;

    const { error: uploadError } = await supabase
      .storage
      .from(BUCKET_NAME)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
    const publicUrl = data && data.publicUrl ? data.publicUrl : '';

    if (!publicUrl) {
      throw new Error('Не удалось получить ссылку на фото.');
    }

    return publicUrl;
  }

  async function insertRecipe(payload) {
    const { data, error } = await supabase
      .from(TABLE_NAME)
      .insert([payload])
      .select('id, title, category, ingredients, steps, image_url, created_at')
      .single();

    if (error) throw error;
    return data;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    clearFeedback();

    if (state.isSubmitting) return;

    // Проверка конфигурации
    if (!supabase) {
      setFeedback('Чтобы сохранить рецепт, нужно подключить Supabase. Откройте README.md и следуйте шагам настройки (создать проект, выполнить SQL, добавить config.js).', 'error');
      return;
    }

    const validation = validateForm();
    if (!validation.ok) {
      setFeedback(validation.message, 'error');
      if (validation.field && typeof validation.field.focus === 'function') {
        validation.field.focus();
      }
      return;
    }

    const { title, category, ingredients, steps, file } = validation.data;

    setSubmitting(true);
    setFeedback('Загружаем фото…', 'info');

    try {
      // 1. Загружаем фото в Storage
      const imageUrl = await uploadPhoto(file);

      setFeedback('Сохраняем рецепт…', 'info');

      // 2. Сохраняем запись в таблицу
      const created = await insertRecipe({
        title,
        category,
        ingredients,
        steps,
        image_url: imageUrl
      });

      // 3. Обновляем интерфейс
      if (created) {
        state.recipes.unshift(created);
      } else {
        // На случай если select не вернулся — перезагрузим список
        await loadRecipes();
      }

      // Переключаем фильтр на категорию нового рецепта, чтобы пользователь его увидела
      state.activeCategory = category;
      filterButtons.forEach((btn) => {
        const isActive = btn.getAttribute('data-category') === category;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
      });

      renderRecipes();
      recipeForm.reset();
      clearFile();
      clearFeedback();
      closeModal(addModal);
      showToast('Рецепт добавлен! Спасибо, что поделились 🧡');

      // Прокручиваем к списку рецептов
      const recipesSection = document.getElementById('recipes');
      if (recipesSection) {
        recipesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      console.error('Ошибка при добавлении рецепта:', err);
      const message = getFriendlyError(err);
      setFeedback(message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function getFriendlyError(err) {
    const raw = String((err && (err.message || err.error_description || err.details)) || err || '').toLowerCase();

    if (raw.includes('bucket') && raw.includes('not found')) {
      return 'Хранилище для фото не найдено. В Supabase создайте bucket "recipe-images" (public) и примените SQL из файла supabase-setup.sql.';
    }
    if (raw.includes('row-level security') || raw.includes('rls') || raw.includes('permission denied') || raw.includes('not authorized')) {
      return 'Нет доступа на сохранение. Проверьте RLS-политики в Supabase (выполните SQL из файла supabase-setup.sql).';
    }
    if (raw.includes('payload too large') || raw.includes('size')) {
      return 'Фото слишком большое. Максимальный размер — 5 МБ.';
    }
    if (raw.includes('failed to fetch') || raw.includes('network')) {
      return 'Не удалось связаться с Supabase. Проверьте интернет-соединение и правильность SUPABASE_URL в config.js.';
    }
    if (raw.includes('duplicate') || raw.includes('unique')) {
      return 'Такой рецепт уже был добавлен. Попробуйте изменить название.';
    }
    if (raw.includes('valid_category') || raw.includes('check')) {
      return 'Проверьте поля формы: категория должна быть Торты, Кексы или Печенье, а поля не должны быть пустыми.';
    }

    return 'Не удалось сохранить рецепт. Проверьте настройки Supabase и попробуйте ещё раз. Детали ошибки в консоли браузера.';
  }

  // ==================== События ====================
  function bindEvents() {
    // Фильтры
    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const category = btn.getAttribute('data-category') || 'all';
        state.activeCategory = category;
        filterButtons.forEach((b) => {
          const isActive = b === btn;
          b.classList.toggle('active', isActive);
          b.setAttribute('aria-selected', String(isActive));
        });
        renderRecipes();
      });
    });

    // Открытие карточки рецепта (клик/клавиатура)
    recipesGrid.addEventListener('click', (e) => {
      const card = e.target.closest('.recipe-card');
      if (!card) return;
      openRecipeModal(card.getAttribute('data-id'));
    });

    recipesGrid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.recipe-card');
      if (!card) return;
      e.preventDefault();
      openRecipeModal(card.getAttribute('data-id'));
    });

    // Модалка просмотра
    recipeModalBackdrop.addEventListener('click', closeRecipeModal);
    recipeModalClose.addEventListener('click', closeRecipeModal);

    // Модалка добавления
    openFormBtn.addEventListener('click', openAddModal);
    heroAddBtn.addEventListener('click', openAddModal);
    addModalBackdrop.addEventListener('click', closeAddModal);
    addModalClose.addEventListener('click', closeAddModal);
    addModalCancel.addEventListener('click', closeAddModal);

    // Форма
    recipeForm.addEventListener('submit', handleSubmit);

    // Фото: выбор
    photoInput.addEventListener('change', () => {
      clearFeedback();
      const file = getSelectedFile();
      if (!file) {
        clearFile();
        return;
      }
      const err = validateFile(file);
      if (err) {
        clearFile();
        setFeedback(err, 'error');
        return;
      }
      showFilePreview(file);
    });

    // Фото: убрать
    fileRemove.addEventListener('click', () => {
      clearFile();
      clearFeedback();
      photoInput.focus();
    });

    // Drag & drop
    ['dragenter', 'dragover'].forEach((evt) => {
      fileDrop.addEventListener(evt, (e) => {
        e.preventDefault();
        fileDrop.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      fileDrop.addEventListener(evt, (e) => {
        e.preventDefault();
        fileDrop.classList.remove('dragover');
      });
    });
    fileDrop.addEventListener('drop', (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) return;
      // Назначаем файл в input
      const dt = new DataTransfer();
      dt.items.add(files[0]);
      photoInput.files = dt.files;
      photoInput.dispatchEvent(new Event('change'));
    });

    // Сброс ошибок при вводе
    [titleInput, categoryInput, ingredientsInput, stepsInput].forEach((input) => {
      input.addEventListener('input', () => {
        if (formFeedback.classList.contains('error')) clearFeedback();
      });
    });
  }

  // ==================== Инициализация ====================
  function init() {
    bindEvents();
    loadRecipes();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
