// Cloudflare Worker：看板與 Notion「To-do list」資料庫的雙向同步中介
// 需要 secret：NOTION_TOKEN（Notion Internal Integration token）

const NOTION_VERSION = "2022-06-28";
const NOTION_DATABASE_ID = "4428bd56-585a-8084-b206-e796464eb433";

const ALLOWED_ORIGINS = [
  "https://aipm-20261226.pages.dev",
  "https://mile-cm101.github.io",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];

const STATUS_TO_BOARD = { "To-do": "todo", Process: "process", Done: "done" };
const STATUS_TO_NOTION = { todo: "To-do", process: "Process", done: "Done" };
const CATEGORY_TO_BOARD = { 工作: "work", 生活: "life" };
const CATEGORY_TO_NOTION = { work: "工作", life: "生活" };
const PRIORITY_TO_BOARD = { High: "high", Medium: "medium", Low: "low" };
const PRIORITY_TO_NOTION = { high: "High", medium: "Medium", low: "Low" };

function corsHeaders(origin) {
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (ALLOWED_ORIGINS.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin) },
  });
}

function plainText(property) {
  const items = property?.rich_text ?? property?.title ?? [];
  return items.map((item) => item.plain_text ?? "").join("").trim();
}

function richText(value) {
  return value ? [{ type: "text", text: { content: value } }] : [];
}

async function notion(env, path, method, body) {
  const response = await fetch(`https://api.notion.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.NOTION_TOKEN}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Notion API ${response.status}: ${data.message ?? "unknown error"}`);
  }
  return data;
}

async function fetchNotionRows(env) {
  const rows = [];
  let cursor;
  do {
    const data = await notion(env, `/databases/${NOTION_DATABASE_ID}/query`, "POST", {
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {}),
    });
    rows.push(...data.results);
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return rows;
}

// Notion 列 → 看板任務；欄位值不在約定範圍內時回傳 null（略過）
export function rowToTask(row) {
  const p = row.properties ?? {};
  const text = plainText(p.Name).slice(0, 50);
  const status = STATUS_TO_BOARD[plainText(p["狀態"])];
  const category = CATEGORY_TO_BOARD[plainText(p["分類"])];
  const priority = PRIORITY_TO_BOARD[plainText(p["優先度"])];
  if (!text || !status || !category || !priority) {
    return null;
  }
  return {
    id: `notion-${row.id.replace(/-/g, "")}`,
    text,
    category,
    priority,
    assignee: plainText(p["負責人"]),
    status,
    createdAt: Date.parse(row.created_time) || Date.now(),
  };
}

function taskToProperties(task) {
  return {
    Name: { title: richText(task.text) },
    優先度: { rich_text: richText(PRIORITY_TO_NOTION[task.priority]) },
    分類: { rich_text: richText(CATEGORY_TO_NOTION[task.category]) },
    狀態: { rich_text: richText(STATUS_TO_NOTION[task.status]) },
    負責人: { rich_text: richText(task.assignee ?? "") },
  };
}

function sameContent(a, b) {
  return (
    a.category === b.category &&
    a.priority === b.priority &&
    a.status === b.status &&
    (a.assignee ?? "") === (b.assignee ?? "")
  );
}

// 以標題比對；兩邊都有且內容不同時以 Notion 為準；只存在一邊的補到另一邊
export function mergeTasks(boardTasks, notionTasks) {
  const summary = { addedToBoard: 0, addedToNotion: 0, updatedOnBoard: 0, unchanged: 0 };
  const notionByTitle = new Map(notionTasks.map((task) => [task.text, task]));
  const merged = [];
  const toCreateInNotion = [];

  for (const task of boardTasks) {
    const remote = notionByTitle.get(task.text);
    if (!remote) {
      merged.push(task);
      toCreateInNotion.push(task);
      summary.addedToNotion += 1;
    } else if (sameContent(task, remote)) {
      merged.push(task);
      summary.unchanged += 1;
    } else {
      merged.push({ ...task, ...remote, id: task.id, createdAt: task.createdAt });
      summary.updatedOnBoard += 1;
    }
    notionByTitle.delete(task.text);
  }

  for (const remote of notionByTitle.values()) {
    merged.push(remote);
    summary.addedToBoard += 1;
  }

  return { merged, toCreateInNotion, summary };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") ?? "";

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405, origin);
    }
    if (!ALLOWED_ORIGINS.includes(origin)) {
      return json({ error: "Origin not allowed" }, 403, origin);
    }
    if (!env.NOTION_TOKEN) {
      return json({ error: "尚未設定 NOTION_TOKEN secret" }, 500, origin);
    }

    try {
      const payload = await request.json();
      if (!Array.isArray(payload.tasks)) {
        return json({ error: "tasks 必須為陣列" }, 400, origin);
      }

      const rows = await fetchNotionRows(env);
      const notionTasks = rows.map(rowToTask).filter(Boolean);
      const skipped = rows.length - notionTasks.length;

      const { merged, toCreateInNotion, summary } = mergeTasks(payload.tasks, notionTasks);

      for (const task of toCreateInNotion) {
        await notion(env, "/pages", "POST", {
          parent: { database_id: NOTION_DATABASE_ID },
          properties: taskToProperties(task),
        });
      }

      return json({ tasks: merged, summary: { ...summary, skipped } }, 200, origin);
    } catch (error) {
      console.error(JSON.stringify({ message: "sync failed", error: String(error) }));
      return json({ error: String(error.message ?? error) }, 502, origin);
    }
  },
};
