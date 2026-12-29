if (
  location.pathname === "/" &&
  /tgWebApp/.test(location.search + location.hash)
) {
  document.write(
    '<script src="https://telegram.org/js/telegram-web-app.js"><\/script>',
  );
}
