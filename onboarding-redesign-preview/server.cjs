const http = require("http");
const fs = require("fs");
const path = require("path");

const root = process.cwd();
const mime = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
};

http
  .createServer((request, response) => {
    const requestPath = request.url === "/" ? "/onboarding-redesign-preview/index.html" : request.url;
    const filePath = path.join(root, decodeURIComponent(requestPath.split("?")[0]));

    fs.readFile(filePath, (error, content) => {
      if (error) {
        response.statusCode = 404;
        response.setHeader("Content-Type", "text/plain; charset=utf-8");
        response.end("Not found");
        return;
      }

      const extension = path.extname(filePath).toLowerCase();
      response.statusCode = 200;
      response.setHeader("Content-Type", mime[extension] ?? "application/octet-stream");
      response.end(content);
    });
  })
  .listen(4174, "127.0.0.1", () => {
    console.log("Onboarding preview: http://localhost:4174/onboarding-redesign-preview/index.html");
  });
