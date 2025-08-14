import fs from "fs";
import path from "path";
import { marked } from "marked";
import { fileURLToPath } from "url";

// Get the current directory path for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const inputDir = path.join(__dirname, "content");
const outputDir = path.join(__dirname, "dist");

// Create output directory if it doesn't exist
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// Configure marked for better Markdown to HTML conversion
marked.setOptions({
  breaks: true,
  gfm: true,
  headerIds: true,
  headerPrefix: "heading-",
});

// Custom renderer to handle images
const renderer = new marked.Renderer();

// Override the paragraph renderer to handle custom image syntax
renderer.paragraph = function (text) {
  // Make sure text is a string
  if (typeof text !== "string") {
    return marked.Renderer.prototype.paragraph.apply(this, arguments);
  }

  // Process custom image syntax ![[filename]]
  const processedText = text.replace(
    /!\[\[([^\]]+)\]\]/g,
    function (match, filename) {
      // Use renderer.currentFile for context
      const currentFile = this.currentFile || "";
      const depth = currentFile.split("/").length - 1;
      const prefix = "../".repeat(depth);
      return `<img src="${prefix}_resources/${filename}" alt="${filename}" />`;
    }.bind(this)
  );

  return marked.Renderer.prototype.paragraph.call(this, processedText);
};

// Also update the standard image renderer
renderer.image = function (href, title, text) {
  // Support both string and object for href
  let imagePath = href;
  if (typeof href === "object" && href !== null && href.href) {
    imagePath = href.href;
  }
  if (typeof imagePath === "string") {
    if (imagePath.startsWith("../_resources") || imagePath.startsWith("./_resources")) {
      const currentFile = this.currentFile || "";
      const depth = currentFile.split("/").length - 1;
      const prefix = "../".repeat(depth);
      imagePath = `${prefix}_resources/${imagePath.split("/").pop()}`;
    }
  }
  return `<img src="${imagePath}" alt="${text || ""}" title="${title || text || ""}" />`;
};

marked.setOptions({ renderer });

// Scan the directory structure
function scanDirectory(dir) {
  const structure = {};

  // Check if there's an index.md in the root
  const indexPath = path.join(dir, "index.md");
  if (fs.existsSync(indexPath)) {
    structure.index = {
      name: "Home",
      chapters: [
        {
          file: "home.html", // Changed from index.html to avoid conflict
          title: "Introduction",
          markdownFile: "index.md",
        },
      ],
    };
  }

  const items = fs.readdirSync(dir, { withFileTypes: true });

  for (const item of items) {
    if (item.isDirectory() && !item.name.startsWith("_")) {
      const categoryPath = path.join(dir, item.name);
      const category = {
        name: item.name.charAt(0).toUpperCase() + item.name.slice(1),
        chapters: [],
      };

      const chapterFiles = fs.readdirSync(categoryPath, {
        withFileTypes: true,
      });

      for (const file of chapterFiles) {
        if (file.isFile() && file.name.endsWith(".md")) {
          const chapterPath = path.join(categoryPath, file.name);
          const title = file.name
            .replace(".md", "")
            .replace(/[-_]/g, " ")
            .replace(/\b\w/g, (l) => l.toUpperCase());

          // Generate HTML filename from markdown filename
          const htmlFile = file.name.replace(".md", ".html");

          category.chapters.push({
            file: path.join(item.name, htmlFile).replace(/\\/g, "/"),
            title: title,
            markdownFile: path
              .relative(inputDir, chapterPath)
              .replace(/\\/g, "/"),
          });
        }
      }

      // Sort chapters by title
      category.chapters.sort((a, b) => a.title.localeCompare(b.title));
      structure[item.name] = category;
    }
  }

  return structure;
}

// Process each markdown file and convert to HTML
function processMarkdownFiles(structure) {
  // Helper to preprocess custom image syntax
  function preprocessCustomImages(md, currentFile) {
    const depth = currentFile.split("/").length - 1;
    const prefix = "../".repeat(depth);
    // Determine the category (if any)
    const parts = currentFile.split("/");
    const category = parts.length > 1 ? parts[0] : null;
    return md.replace(/!\[\[([^\]]+)\]\]/g, (match, filename) => {
      let imagePath;
      if (category) {
        // Check if file exists in chapter's own _resources
        const localResourcePath = path.join(inputDir, category, '_resources', filename);
        if (fs.existsSync(localResourcePath)) {
          imagePath = `${category}/_resources/${filename}`;
        } else {
          imagePath = `_resources/${filename}`;
        }
      } else {
        imagePath = `_resources/${filename}`;
      }
      return `![](${prefix}${imagePath})`;
    });
  }
  // Process the index.md file if it exists
  if (structure.index) {
    const chapter = structure.index.chapters[0];
    const markdownPath = path.join(inputDir, chapter.markdownFile);
    const htmlPath = path.join(outputDir, chapter.file);
    let markdownContent = fs.readFileSync(markdownPath, "utf8");
    markdownContent = preprocessCustomImages(markdownContent, chapter.file);
    renderer.currentFile = chapter.file; // Set context for renderer
    const htmlContent = marked.parse(markdownContent, { renderer });
    const fullHtml = createHtmlFile(
      chapter.title,
      htmlContent,
      structure,
      chapter.file
    );
    fs.writeFileSync(htmlPath, fullHtml);
  }
  Object.keys(structure).forEach((categoryKey) => {
    if (categoryKey === "index") return;
    const category = structure[categoryKey];
    category.chapters.forEach((chapter) => {
      const markdownPath = path.join(inputDir, chapter.markdownFile);
      const htmlPath = path.join(outputDir, chapter.file);
      const dir = path.dirname(htmlPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      let markdownContent = fs.readFileSync(markdownPath, "utf8");
      markdownContent = preprocessCustomImages(markdownContent, chapter.file);
      renderer.currentFile = chapter.file; // Set context for renderer
      const htmlContent = marked.parse(markdownContent, { renderer });
      const fullHtml = createHtmlFile(
        chapter.title,
        htmlContent,
        structure,
        chapter.file
      );
      fs.writeFileSync(htmlPath, fullHtml);
    });
  });
}

// Create the complete HTML file with navigation and content
function createHtmlFile(title, content, structure, currentFile) {
  // Determine the current directory depth to calculate the correct path prefix
  const currentDirDepth = currentFile.split("/").length - 1;
  const pathPrefix = "../".repeat(currentDirDepth);

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
    <link rel="stylesheet" href="${pathPrefix}styles.css">
    <script src="https://cdn.jsdelivr.net/npm/marked/marked.min.js"></script>
</head>
<body>
    <div class="container">
        <nav class="sidebar">
            <div class="toc">
                ${generateTOCHtml(structure, currentFile)}
            </div>
        </nav>
        <main class="content">
            <div class="markdown-content">
                ${content}
            </div>
        </main>
        <aside class="sidebar-right">
            <div class="progress">
                <h3>Reading Progress</h3>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: 0%"></div>
                </div>
            </div>
            <div class="related-topics">
                <h3>Related Topics</h3>
                <ul>
                </ul>
            </div>
            <div class="bookmarks">
                <h3>Bookmarks</h3>
                <ul>
                </ul>
            </div>
        </aside>
    </div>
    <script src="${pathPrefix}script.js"></script>
</body>
</html>`;
}

// Generate HTML for the table of contents
function generateTOCHtml(structure, currentFile) {
  let tocHtml = "";

  // Determine the current directory depth to calculate the correct path prefix
  const currentDirDepth = currentFile.split("/").length - 1;
  const pathPrefix = "../".repeat(currentDirDepth);

  // Add the index link if it exists
  if (structure.index) {
    const indexChapter = structure.index.chapters[0];
    const isActive = indexChapter.file === currentFile;
    tocHtml += `<div class="category${isActive ? '' : ' collapsed'}">
        <div class="category-header">Home</div>
        <div class="chapters">
            <div class="chapter ${isActive ? "active" : ""}">
                <a href="${pathPrefix}${indexChapter.file}" class="${isActive ? "active" : ""}">${indexChapter.title}</a>
            </div>
        </div>
    </div>`;
  }

  Object.keys(structure).forEach((categoryKey) => {
    if (categoryKey === "index") return; // Skip index as we already added it

    const category = structure[categoryKey];
    const isCurrentCategory = category.chapters.some(
      (chapter) => chapter.file === currentFile
    );

    tocHtml += `<div class="category${isCurrentCategory ? '' : ' collapsed'}">`;
    tocHtml += `<div class="category-header">${category.name}</div>`;
    tocHtml += '<div class="chapters">';

    category.chapters.forEach((chapter) => {
      const isActive = chapter.file === currentFile;
      // Use the pathPrefix to ensure links go to the correct location
      const href = `${pathPrefix}${chapter.file}`;
      tocHtml += `<div class="chapter ${isActive ? "active" : ""}">`;
      tocHtml += `<a href="${href}" class="${isActive ? "active" : ""}">${chapter.title}</a>`;
      tocHtml += "</div>";
    });

    tocHtml += "</div></div>";
  });

  return tocHtml;
}

// Copy resources
function copyResources() {
  // Copy main _resources directory
  const mainResourcesPath = path.join(inputDir, "_resources");
  if (fs.existsSync(mainResourcesPath)) {
    copyDir(mainResourcesPath, path.join(outputDir, "_resources"));
  }

  // Copy category-specific _resources directories
  const items = fs.readdirSync(inputDir, { withFileTypes: true });
  for (const item of items) {
    if (item.isDirectory() && !item.name.startsWith("_")) {
      const categoryPath = path.join(inputDir, item.name);
      const categoryResourcesPath = path.join(categoryPath, "_resources");

      if (fs.existsSync(categoryResourcesPath)) {
        copyDir(
          categoryResourcesPath,
          path.join(outputDir, item.name, "_resources")
        );
      }
    }
  }
}

function copyDir(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }

  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// Create the main index.html file that redirects to the home.html
function createIndexFile() {
  const indexHtml = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Documentation</title>
    <link rel="stylesheet" href="styles.css">
    <meta http-equiv="refresh" content="0; url=home.html">
</head>
<body>
    <div class="container">
        <div class="content">
            <h1>Redirecting to Documentation...</h1>
            <p>If you are not redirected automatically, please <a href="home.html">click here</a>.</p>
        </div>
    </div>
</body>
</html>`;

  fs.writeFileSync(path.join(outputDir, "index.html"), indexHtml);
}

// Generate the script.js file with the content structure
function generateScript(structure) {
  const scriptContent = `
document.addEventListener('DOMContentLoaded', function() {
    // Add click handlers for categories
    document.querySelectorAll('.category-header').forEach(header => {
        header.addEventListener('click', function() {
            const category = this.parentElement;
            category.classList.toggle('collapsed');
        });
    });
    
    // Add click handlers for chapters
    document.querySelectorAll('.chapter').forEach(chapter => {
        chapter.addEventListener('click', function(e) {
            // If it's a link, let the browser handle the navigation
            if (e.target.tagName === 'A') return;
            
            // Remove active class from all chapters
            document.querySelectorAll('.chapter').forEach(c => c.classList.remove('active'));
            // Add active class to clicked chapter
            this.classList.add('active');
            
            // Load the chapter content
            const file = this.querySelector('a').getAttribute('href');
            window.location.href = file;
        });
    });
    
    // Initialize reading progress
    updateReadingProgress();
});

function updateReadingProgress() {
    // Simple progress calculation based on scroll position
    window.addEventListener('scroll', function() {
        const winScroll = document.body.scrollTop || document.documentElement.scrollTop;
        const height = document.documentElement.scrollHeight - document.documentElement.clientHeight;
        const scrolled = (winScroll / height) * 100;
        const progressFill = document.querySelector('.progress-fill');
        if (progressFill) {
            progressFill.style.width = scrolled + '%';
        }
    });
}

function updateRelatedTopics(topics) {
    const container = document.querySelector('.related-topics ul');
    if (!container) return;
    
    container.innerHTML = '';
    topics.forEach(topic => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = topic.link;
        a.textContent = topic.title;
        li.appendChild(a);
        container.appendChild(li);
    });
}

function updateBookmarks(bookmarks) {
    const container = document.querySelector('.bookmarks ul');
    if (!container) return;
    
    container.innerHTML = '';
    bookmarks.forEach(bookmark => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = bookmark.link;
        a.textContent = bookmark.title;
        li.appendChild(a);
        container.appendChild(li);
    });
}
`;

  fs.writeFileSync(path.join(outputDir, "script.js"), scriptContent);
}

// Copy the CSS file
function copyStaticFiles() {
  fs.copyFileSync(
    path.join(__dirname, "styles.css"),
    path.join(outputDir, "styles.css")
  );
}

// Main build process
const structure = scanDirectory(inputDir);
processMarkdownFiles(structure);
copyResources();
createIndexFile();
copyStaticFiles();
generateScript(structure);

console.log("Build completed successfully!");
