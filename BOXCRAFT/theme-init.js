// Задава темата преди рисуване, за да няма мигане при презареждане (по подразбиране: тъмна)
(function () {
  let theme = "dark";
  try {
    const saved = localStorage.getItem("bc_theme");
    if (saved === "light" || saved === "dark") theme = saved;
  } catch (e) {
    // localStorage е недостъпен, остава тъмната тема
  }
  document.documentElement.setAttribute("data-theme", theme);
})();
