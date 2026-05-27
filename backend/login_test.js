const http = require("http");
const app = require("./src/app");

const PORT = 4011;
const BASE_URL = `http://localhost:${PORT}/api/v1`;

const payloads = [
  {email:'aditi.admin@scms.edu', password:'Admin@123', role:'admin'},
  {email:'aditi.admin@scms.edu ', password:'Admin@123', role:'admin'},
  {email:'Aditi.Admin@scms.edu', password:'Admin@123', role:'admin'},
  {email:'aditi.admin@scms.edu', password:'Admin@123', role:'Admin'},
  {email:'aditi.admin@scms.edu', password:'Admin@123', role:'admin '}
];

function apiRequest(method, path, body) {
  return new Promise((resolve) => {
    const url = new URL(BASE_URL + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: method,
      headers: { "Content-Type": "application/json" }
    };
    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        let json = {};
        try { json = JSON.parse(data); } catch (e) {}
        resolve({ status: res.statusCode, message: json.message || "No message" });
      });
    });
    req.on("error", (err) => resolve({ status: 0, message: err.message }));
    req.write(JSON.stringify(body));
    req.end();
  });
}

async function run() {
  const server = app.listen(PORT);
  try {
    for (let i = 0; i < payloads.length; i++) {
        const res = await apiRequest("POST", "/auth/login", payloads[i]);
        console.log(`${i+1}) Payload: ${JSON.stringify(payloads[i])}`);
        console.log(`   Status: ${res.status}, Message: ${res.message}`);
    }
  } finally {
    server.close();
  }
}
run();
