const api = 'https://dummyjson.com/products'
const list = document.querySelector('#list')
const searchForm = document.querySelector('#search-form')
const searchInput = document.querySelector('#search')
const categorySelect = document.querySelector('#category')
const sortSelect = document.querySelector('#sort')
const onlyFavorites = document.querySelector('#only-favorites')
const moreButton = document.querySelector('#more')
const loading = document.querySelector('#loading')
const loadError = document.querySelector('#load-error')
const retryLoad = document.querySelector('#retry-load')
const empty = document.querySelector('#empty')
const addForm = document.querySelector('#add-form')
const titleInput = document.querySelector('#title')
const priceInput = document.querySelector('#price')
const addCategory = document.querySelector('#add-category')
const descriptionInput = document.querySelector('#description')
const addButton = document.querySelector('#add')
const formError = document.querySelector('#form-error')
const formStatus = document.querySelector('#form-status')
const retryAdd = document.querySelector('#retry-add')
const categoryError = document.querySelector('#category-error')
const retryCategories = document.querySelector('#retry-categories')

let products = []
let localProducts = readStorage('catalog-local')
let favorites = readStorage('catalog-favorites')
let skip = 0
let total = 0
let query = ''
let category = ''
let requestId = 0
let busy = false
let retryReset = true

function readStorage(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key))
    return Array.isArray(data) ? data.filter(item => item && Number.isFinite(item.id) && typeof item.title === 'string') : []
  } catch {
    return []
  }
}

async function getData(url, options) {
  const response = await fetch(url, options)
  if (!response.ok) {
    throw new Error(`Ошибка запроса (${response.status}). Попробуйте ещё раз.`)
  }
  if (options?.method === 'POST' && response.status !== 201) {
    throw new Error(`Товар не добавлен. Статус: ${response.status}.`)
  }
  return response.json()
}

function errorText(err) {
  return err instanceof TypeError ? 'Ошибка сети. Проверьте подключение к интернету.' : err.message
}

function matchesFilters(product) {
  return (!query || product.title.toLowerCase().includes(query.toLowerCase())) && (!category || product.category === category)
}

function visibleProducts() {
  let items = onlyFavorites.checked ? favorites.filter(matchesFilters) : [...localProducts.filter(matchesFilters), ...products]
  if (sortSelect.value) {
    const [field, order] = sortSelect.value.split('-')
    items = [...items].sort((a, b) => {
      if (a[field] == null) return b[field] == null ? 0 : 1
      if (b[field] == null) return -1
      return order === 'asc' ? a[field] - b[field] : b[field] - a[field]
    })
  }
  return items
}

function renderProducts() {
  list.replaceChildren()
  const items = visibleProducts()

  for (const product of items) {
    const card = document.createElement('article')
    card.className = 'product'
    card.dataset.id = product.id
    card.tabIndex = 0

    if (product.thumbnail) {
      const image = document.createElement('img')
      image.src = product.thumbnail
      image.alt = product.title
      card.append(image)
    }

    const title = document.createElement('h3')
    title.textContent = product.title
    card.append(title)

    for (const text of [`Цена: ${product.price} $`, `Категория: ${product.category}`, `Рейтинг: ${product.rating ?? '—'}`]) {
      const paragraph = document.createElement('p')
      paragraph.textContent = text
      card.append(paragraph)
    }

    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.action = 'favorite'
    const active = favorites.some(item => item.id === product.id)
    button.textContent = active ? 'В избранном' : 'В избранное'
    button.classList.toggle('active', active)
    button.setAttribute('aria-pressed', active)
    card.append(button)
    list.append(card)
  }

  empty.hidden = items.length > 0 || busy || loadError.textContent !== ''
  moreButton.hidden = onlyFavorites.checked || query !== '' || category !== '' || skip >= total
  moreButton.disabled = busy
}

async function loadProducts(reset = false) {
  const currentRequest = ++requestId
  retryReset = reset
  if (reset) {
    skip = 0
    products = []
  }
  busy = true
  loading.hidden = false
  loadError.textContent = ''
  retryLoad.hidden = true
  renderProducts()

  try {
    let url = `${api}?limit=10&skip=${skip}`
    if (query) url = `${api}/search?q=${encodeURIComponent(query)}&limit=0`
    if (category) url = `${api}/category/${encodeURIComponent(category)}?limit=0`

    const data = await getData(url)
    if (currentRequest !== requestId) return
    products.push(...data.products)
    skip += data.products.length
    total = data.total
  } catch (err) {
    if (currentRequest === requestId) {
      loadError.textContent = errorText(err)
      retryLoad.hidden = false
    }
  } finally {
    if (currentRequest === requestId) {
      busy = false
      loading.hidden = true
      renderProducts()
    }
  }
}

async function loadCategories() {
  retryCategories.hidden = true
  categoryError.textContent = ''
  try {
    const categories = await getData(`${api}/categories`)
    categorySelect.replaceChildren(new Option('Все', ''))
    addCategory.replaceChildren(new Option('Выберите категорию', ''))
    for (const item of categories) {
      categorySelect.append(new Option(item.name, item.slug))
      addCategory.append(new Option(item.name, item.slug))
    }
  } catch (err) {
    categoryError.textContent = errorText(err)
    retryCategories.hidden = false
  }
}

function resetFilters() {
  searchInput.value = ''
  categorySelect.value = ''
  sortSelect.value = ''
  onlyFavorites.checked = false
  query = ''
  category = ''
}

function toggleFavorite(product) {
  const next = favorites.some(item => item.id === product.id) ? favorites.filter(item => item.id !== product.id) : [...favorites, product]
  try {
    localStorage.setItem('catalog-favorites', JSON.stringify(next))
    favorites = next
    renderProducts()
  } catch {
    loadError.textContent = 'Не удалось сохранить избранное. Проверьте настройки браузера.'
  }
}

function openModal() {
  const previousFocus = document.activeElement
  const overlay = document.createElement('div')
  overlay.className = 'overlay'
  const box = document.createElement('div')
  box.className = 'modal'
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-modal', 'true')
  box.setAttribute('aria-label', 'Данные товара')
  const closeButton = document.createElement('button')
  closeButton.className = 'close'
  closeButton.textContent = '×'
  closeButton.setAttribute('aria-label', 'Закрыть')
  const content = document.createElement('div')
  content.textContent = 'Загрузка...'

  function close() {
    overlay.remove()
    document.removeEventListener('keydown', onKeydown)
    previousFocus.focus()
  }

  function onKeydown(event) {
    if (event.key === 'Escape') close()
    if (event.key === 'Tab') {
      const buttons = box.querySelectorAll('button')
      if (event.shiftKey && document.activeElement === buttons[0]) {
        event.preventDefault()
        buttons[buttons.length - 1].focus()
      } else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
        event.preventDefault()
        buttons[0].focus()
      }
    }
  }

  closeButton.addEventListener('click', close)
  overlay.addEventListener('click', event => {
    if (event.target === overlay) close()
  })
  document.addEventListener('keydown', onKeydown)
  box.append(closeButton, content)
  overlay.append(box)
  document.body.append(overlay)
  closeButton.focus()
  return { content }
}

async function showDetails(id) {
  const modal = openModal()
  async function loadDetails() {
    modal.content.textContent = 'Загрузка...'
    try {
      const product = localProducts.find(item => item.id === id) || await getData(`${api}/${id}`)
      modal.content.replaceChildren()
      const title = document.createElement('h2')
      title.textContent = product.title
      modal.content.append(title)
      for (const text of [product.description, `Бренд: ${product.brand || '—'}`, `Остаток: ${product.stock ?? '—'}`, `Цена: ${product.price} $`, `Рейтинг: ${product.rating ?? '—'}`]) {
        const paragraph = document.createElement('p')
        paragraph.textContent = text
        modal.content.append(paragraph)
      }
    } catch (err) {
      modal.content.textContent = errorText(err)
      const retry = document.createElement('button')
      retry.textContent = 'Повторить'
      retry.addEventListener('click', loadDetails)
      modal.content.append(retry)
    }
  }
  await loadDetails()
}

function validateField(input, errorId, valid, text) {
  document.querySelector(errorId).textContent = valid ? '' : text
  input.classList.toggle('invalid', !valid)
  input.setAttribute('aria-invalid', !valid)
  return valid
}

async function addProduct(event) {
  event.preventDefault()
  if (addButton.disabled) return
  const title = titleInput.value.trim()
  const price = Number(priceInput.value)
  const description = descriptionInput.value.trim()
  const validTitle = validateField(titleInput, '#title-error', title.length >= 3, 'Название должно содержать минимум 3 символа.')
  const validPrice = validateField(priceInput, '#price-error', Number.isFinite(price) && price > 0, 'Введите цену больше 0.')
  const validDescription = validateField(descriptionInput, '#description-error', description.length >= 10, 'Описание должно содержать минимум 10 символов.')
  const validCategory = validateField(addCategory, '#add-category-error', addCategory.value !== '', 'Выберите категорию.')
  formStatus.textContent = ''
  formError.textContent = ''
  retryAdd.hidden = true
  if (!validTitle || !validPrice || !validDescription || !validCategory) return

  addButton.disabled = true
  formStatus.textContent = 'Загрузка...'
  try {
    const data = await getData(`${api}/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, price, category: addCategory.value, description })
    })
    const id = Math.max(Date.now(), ...localProducts.map(item => item.id + 1))
    const product = { ...data, title, price, description, category: addCategory.value, id }
    const next = [product, ...localProducts]
    localStorage.setItem('catalog-local', JSON.stringify(next))
    localProducts = next
    addForm.reset()
    formStatus.textContent = 'Товар добавлен.'
    resetFilters()
    loadProducts(true)
  } catch (err) {
    formStatus.textContent = ''
    formError.textContent = errorText(err)
    retryAdd.hidden = false
  } finally {
    addButton.disabled = false
  }
}

searchForm.addEventListener('submit', event => {
  event.preventDefault()
  query = searchInput.value.trim()
  category = ''
  categorySelect.value = ''
  loadProducts(true)
})

searchInput.addEventListener('input', () => {
  categorySelect.value = ''
})

categorySelect.addEventListener('change', () => {
  category = categorySelect.value
  query = ''
  searchInput.value = ''
  loadProducts(true)
})

sortSelect.addEventListener('change', renderProducts)
onlyFavorites.addEventListener('change', renderProducts)
document.querySelector('#reset').addEventListener('click', () => {
  resetFilters()
  loadProducts(true)
})
moreButton.addEventListener('click', () => {
  if (!busy && !query && !category && !onlyFavorites.checked) loadProducts()
})
retryLoad.addEventListener('click', () => loadProducts(retryReset))
retryCategories.addEventListener('click', loadCategories)
addForm.addEventListener('submit', addProduct)
retryAdd.addEventListener('click', () => addForm.requestSubmit())

list.addEventListener('click', event => {
  const card = event.target.closest('[data-id]')
  if (!card || !list.contains(card)) return
  const id = Number(card.dataset.id)
  if (event.target.closest('[data-action="favorite"]')) {
    const product = [...localProducts, ...products, ...favorites].find(item => item.id === id)
    if (product) toggleFavorite(product)
    return
  }
  showDetails(id)
})

list.addEventListener('keydown', event => {
  if (event.target.matches('.product') && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault()
    showDetails(Number(event.target.dataset.id))
  }
})

loadProducts(true)
loadCategories()
