const httpInstance = require('http');
const portNumber = 8080;
const hostName = '127.0.0.1';     // Only this computer can connect
const fs = require('fs');
const path = require('path');

// The only folders that scripts and stylesheets are served from
const scriptFolder = path.join(__dirname, 'js') + path.sep;
const styleFolder = path.join(__dirname, 'css') + path.sep;

const httpServer = httpInstance.createServer((request, response) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(request.url.split('?')[0]);     // The query, such as ?id=..., is not part of the path
  } catch (error) {
    notFound(response);       // Badly encoded
    return;
  }

  if (urlPath.endsWith('.js')) {
    serveFrom(scriptFolder, urlPath, response, 'application/javascript');
  } else if (urlPath.endsWith('.css')) {
    serveFrom(styleFolder, urlPath, response, 'text/css');
  } else if (urlPath === '/favicon.ico') {
    readFile(path.join(__dirname, 'favicon.ico'), response, 'image/x-icon');
  } else {
    readFile(path.join(__dirname, 'index.html'), response, 'text/html');
  }
});

/**
 * Serves the file the path points to, but only if it is inside the given folder once any '..' has been resolved.
 */
function serveFrom(folder, urlPath, response, contentType) {
  const filename = path.join(__dirname, urlPath);
  if (!filename.startsWith(folder) || filename.includes('\0')) {
    notFound(response);
    return;
  }
  readFile(filename, response, contentType);
}

function notFound(response) {
  response.writeHead(404);
  response.end('Error: File not found');
}

httpServer.listen(portNumber, hostName, () => {
  console.log('Server is listening on port ' + portNumber);
});

function readFile(filename, response, contentType) {
  return fs.readFile(filename, function (error, data) {
    if (error) {
      notFound(response);
    } else {
      response.writeHead(200, { 'Content-Type': contentType });
      response.end(data);
    }
  });
}
