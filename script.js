document.addEventListener("DOMContentLoaded", function () {
  // Add click handlers for categories
  document.querySelectorAll(".category-header").forEach((header) => {
    header.addEventListener("click", function () {
      const category = this.parentElement;
      category.classList.toggle("collapsed");
    });
  });

  // Add click handlers for chapters
  document.querySelectorAll(".chapter").forEach((chapter) => {
    chapter.addEventListener("click", function (e) {
      // If it's a link, let the browser handle the navigation
      if (e.target.tagName === "A") return;

      // Remove active class from all chapters
      document
        .querySelectorAll(".chapter")
        .forEach((c) => c.classList.remove("active"));
      // Add active class to clicked chapter
      this.classList.add("active");

      // Load the chapter content
      const file = this.querySelector("a").getAttribute("href");
      window.location.href = file;
    });
  });

  // Initialize reading progress
  updateReadingProgress();
});

function updateReadingProgress() {
  // Simple progress calculation based on scroll position
  window.addEventListener("scroll", function () {
    const winScroll =
      document.body.scrollTop || document.documentElement.scrollTop;
    const height =
      document.documentElement.scrollHeight -
      document.documentElement.clientHeight;
    const scrolled = (winScroll / height) * 100;
    const progressFill = document.querySelector(".progress-fill");
    if (progressFill) {
      progressFill.style.width = scrolled + "%";
    }
  });
}

function updateRelatedTopics(topics) {
  const container = document.querySelector(".related-topics ul");
  if (!container) return;

  container.innerHTML = "";
  topics.forEach((topic) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = topic.link;
    a.textContent = topic.title;
    li.appendChild(a);
    container.appendChild(li);
  });
}

function updateBookmarks(bookmarks) {
  const container = document.querySelector(".bookmarks ul");
  if (!container) return;

  container.innerHTML = "";
  bookmarks.forEach((bookmark) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = bookmark.link;
    a.textContent = bookmark.title;
    li.appendChild(a);
    container.appendChild(li);
  });
}
