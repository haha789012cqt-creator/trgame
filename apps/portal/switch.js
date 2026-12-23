/* global document, location, history, window */
// 旧站自管其路由和登录，仅在同源窗口同步书签。
const frame = document.querySelector('iframe')
const direct = document.querySelector('#direct')
const target = () => '/kotobit/app/' + location.search + location.hash
function openBook() {
  direct.href = target()
  frame.src = target()
}
frame.addEventListener('load', () => {
  const book = frame.contentWindow
  if (book.location.pathname !== '/kotobit/app/') return
  book.addEventListener('hashchange', () => {
    history.replaceState(null, '', '/kotobit/' + location.search + book.location.hash)
    direct.href = target()
  })
})
window.addEventListener('hashchange', openBook)
openBook()
