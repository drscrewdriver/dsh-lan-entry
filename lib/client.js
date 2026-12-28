window.__ModuleLoader__.load({
	id: "dsh-lan-entry",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		// src/client/locales.ts
		/** UI dictionaries for the dsh-lan-entry settings section. */
		const NS = "dsh-lan-entry";
		const zh = {
			title: "局域网接入",
			description: "这里显示当前桌面宿主的网页入口。桌面端默认只监听 127.0.0.1；可在下方启动固定端口反代，把当前动态端口稳定映射到一个固定端口，供局域网 / 手机被控（默认关闭）。",
			port: "端口",
			token: "Auth token",
			url: "完整入口 URL",
			copy: "复制",
			copied: "已复制",
			copyFailed: "复制失败",
			show: "显示",
			hide: "隐藏",
			refresh: "刷新",
			refreshing: "读取中…",
			unavailable: "未捕获入口信息",
			unavailableHint: "请重启 DSH 后重新打开此页面。",
			loadError: "读取入口信息失败",
			onlyDisplayNote: "不启动反代时本插件仅显示入口信息：不修改监听地址，不做端口转发，也不会自动暴露网络。",
			secretWarning: "token 相当于登录凭据，请勿分享给不信任的人。",
			masked: "••••••••••••",
			proxyTitle: "固定端口反代（可选）",
			proxyDescription: "点击「启动反代」后，独立脚本进程在本机固定端口监听，把请求转发到当前动态端口。桌面重启换了端口会自动跟随；反代在桌面退出后仍保持运行，直到你点击停止。",
			proxyPort: "固定端口",
			proxyStart: "启动反代",
			proxyStarting: "启动中…",
			proxyStop: "停止反代",
			proxyStopping: "停止中…",
			proxyRunning: "运行中",
			proxyStopped: "未启动",
			proxyError: "反代操作失败",
			proxyWarning: "注意：反代会把桌面入口暴露到局域网。访问仍需要上面的 Auth token，请只在可信网络开启。",
			proxyLanUrls: "固定入口 URL（局域网）",
			proxyLocalUrl: "固定入口 URL（本机）",
			proxyNoLan: "未检测到局域网 IPv4 地址；可先用下面的本机固定入口。",
			proxyFirewallHint: "手机打不开时，请确认手机与电脑在同一网络，并在 Windows 防火墙中允许该端口入站。",
			proxyNote: "反代是独立脚本进程，只跟随动态端口并做转发，不改变 DSH 的认证方式。停止按钮会结束后台进程并释放端口。",
			proxyLock: "锁定：随桌面版启动自动开启反代",
			proxyLockedHint: "已锁定：桌面版每次启动都会自动在固定端口拉起反代，无需人工开启；解锁后才能修改端口或停止反代。",
			proxyUnlockedHint: "未锁定：需要在本页手动启动反代；锁定后桌面版启动时会自动开启。",
			proxySaving: "处理中…"
		};
		const dictionaries = {
			zh,
			en: {
				title: "LAN entry",
				description: "This page shows the current desktop host's web entry. The desktop host listens only on 127.0.0.1; start the optional fixed-port reverse proxy below to map the current dynamic port to a stable port for LAN / phone access (off by default).",
				port: "Port",
				token: "Auth token",
				url: "Full entry URL",
				copy: "Copy",
				copied: "Copied",
				copyFailed: "Copy failed",
				show: "Show",
				hide: "Hide",
				refresh: "Refresh",
				refreshing: "Loading…",
				unavailable: "Entry not captured",
				unavailableHint: "Restart DSH and open this page again.",
				loadError: "Could not read the entry info",
				onlyDisplayNote: "While the proxy is not started this plugin only displays the entry info: it does not change the listen address, forward ports, or expose anything to the network.",
				secretWarning: "The token is a login credential — do not share it with anyone you do not trust.",
				masked: "••••••••••••",
				proxyTitle: "Fixed-port reverse proxy (optional)",
				proxyDescription: "After you press Start, a separate proxy process listens on a fixed local port and forwards requests to the current dynamic port. It follows a new port after a desktop restart and keeps running after DSH exits until you press Stop.",
				proxyPort: "Fixed port",
				proxyStart: "Start proxy",
				proxyStarting: "Starting…",
				proxyStop: "Stop proxy",
				proxyStopping: "Stopping…",
				proxyRunning: "Running",
				proxyStopped: "Stopped",
				proxyError: "Proxy action failed",
				proxyWarning: "This exposes the desktop entry to your LAN. Access still requires the Auth token above — only enable it on a trusted network.",
				proxyLanUrls: "Stable entry URLs (LAN)",
				proxyLocalUrl: "Stable entry URL (local)",
				proxyNoLan: "No LAN IPv4 address was found; use the local stable entry below for now.",
				proxyFirewallHint: "If your phone cannot connect, make sure it is on the same network as this PC and allow inbound traffic to this port in Windows Firewall.",
				proxyNote: "The proxy is a separate script process that only follows the dynamic port and forwards traffic; it does not change DSH authentication. Stop ends the background process and releases the port.",
				proxyLock: "Lock: auto-start the proxy with the desktop app",
				proxyLockedHint: "Locked: every desktop start automatically brings the proxy up on the fixed port, with no manual step. Unlock to change the port or stop the proxy.",
				proxyUnlockedHint: "Unlocked: start the proxy manually here. Lock it to have it start automatically whenever the desktop app starts.",
				proxySaving: "Working…"
			}
		};
		const zhRecord = zh;
		let active = (key) => zhRecord[key] ?? key;
		/** Install the live translate function bound to the NS namespace. */
		function setTranslate(fn) {
			active = fn;
		}
		/** Translate one UI key in the active locale. */
		function translate(key) {
			return active(key);
		}
		Object.keys(zh);
		// src/shared.ts
		const INFO_PATH = "/api/dsh-lan-entry/info";
		const PROXY_START_PATH = "/api/dsh-lan-entry/proxy/start";
		const PROXY_STOP_PATH = "/api/dsh-lan-entry/proxy/stop";
		const PROXY_LOCK_PATH = "/api/dsh-lan-entry/proxy/lock";
		// src/client/styles.ts
		const TEXT = "var(--dsw-color-text, inherit)";
		const MUTED = "var(--dsw-color-muted, #6b7280)";
		const BORDER = "var(--dsw-color-border, rgba(127, 127, 127, 0.3))";
		const SURFACE = "var(--dsw-color-surface, rgba(127, 127, 127, 0.06))";
		const SUCCESS = "var(--dsw-color-success, #15803d)";
		const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, \"Liberation Mono\", monospace";
		const buttonStyle = {
			padding: "3px 10px",
			borderRadius: 6,
			border: "1px solid " + BORDER,
			background: "transparent",
			color: TEXT,
			cursor: "pointer",
			fontSize: "0.84em",
			fontFamily: "inherit",
			lineHeight: 1.6,
			whiteSpace: "nowrap"
		};
		const disabledStyle = {
			opacity: .55,
			cursor: "default"
		};
		const noticeStyle = {
			display: "flex",
			flexDirection: "column",
			gap: 4,
			padding: "10px 12px",
			borderRadius: 8,
			border: "1px solid " + BORDER,
			background: SURFACE
		};
		const valueStyle = {
			fontFamily: MONO,
			fontSize: "0.95em",
			padding: "5px 10px",
			borderRadius: 8,
			border: "1px solid " + BORDER,
			background: SURFACE,
			wordBreak: "break-all",
			flex: "1 1 220px",
			minWidth: 0,
			boxSizing: "border-box"
		};
		const inputStyle = {
			fontFamily: MONO,
			fontSize: "0.95em",
			padding: "3px 8px",
			borderRadius: 6,
			border: "1px solid " + BORDER,
			background: SURFACE,
			color: TEXT,
			width: 96,
			boxSizing: "border-box"
		};
		// src/client/proxy-panel.tsx
		/**
		* dsh-lan-entry — optional fixed-port reverse proxy panel.
		*
		* Renders inside the "LAN entry" settings section once the dynamic entry is
		* known. Starting / stopping posts to the authenticated same-origin routes;
		* every POST is explicit user action and the proxy stays off until then.
		*/
		function UrlRow(props) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					alignItems: "center",
					gap: 8
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: {
						...valueStyle,
						flex: "1 1 auto"
					},
					children: props.url
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: props.onCopy,
					style: buttonStyle,
					children: props.copyText
				})]
			});
		}
		function ProxyPanel(props) {
			const { info, tr } = props;
			const proxy = info.proxy;
			const running = proxy.running && proxy.port !== null;
			const locked = info.lock.locked;
			const [portText, setPortText] = (0, react.useState)(String(proxy.port ?? info.lock.port ?? info.defaultFixedPort));
			const [busy, setBusy] = (0, react.useState)(null);
			const [error, setError] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				if (proxy.running && proxy.port !== null) setPortText(String(proxy.port));
			}, [proxy.running, proxy.port]);
			async function post(path, body, kind) {
				setBusy(kind);
				setError(null);
				try {
					const response = await fetch(path, {
						method: "POST",
						credentials: "same-origin",
						cache: "no-store",
						headers: {
							"content-type": "application/json",
							accept: "application/json"
						},
						body: JSON.stringify(body)
					});
					const payload = await response.json().catch(() => null);
					if (!response.ok || payload?.ok !== true) throw new Error(payload?.error?.message ?? "HTTP " + String(response.status));
				} catch (cause) {
					setError(cause instanceof Error ? cause.message : String(cause));
				} finally {
					setBusy(null);
					try {
						await props.onRefresh();
					} catch {}
				}
			}
			async function toggleLock(next) {
				if (next) await post(PROXY_LOCK_PATH, {
					locked: true,
					port: Number(portText)
				}, "lock");
				else await post(PROXY_LOCK_PATH, { locked: false }, "lock");
			}
			const fixedPort = running ? proxy.port : null;
			const token = info.token ?? "";
			const lanUrls = fixedPort !== null ? info.lanAddresses.map((ip) => ({
				field: "proxy-lan-" + ip,
				url: "http://" + ip + ":" + String(fixedPort) + "/?token=" + token
			})) : [];
			const localUrl = fixedPort !== null ? "http://127.0.0.1:" + String(fixedPort) + "/?token=" + token : null;
			const shownError = error ?? proxy.error;
			const busyNow = busy !== null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				style: {
					display: "flex",
					flexDirection: "column",
					gap: 10,
					paddingTop: 14,
					borderTop: "1px solid " + BORDER
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", {
						style: {
							margin: 0,
							fontSize: "1em",
							fontWeight: 600
						},
						children: tr("proxyTitle")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: {
							margin: 0,
							fontSize: "0.88em",
							color: MUTED
						},
						children: tr("proxyDescription")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 8,
							fontSize: "0.86em",
							color: TEXT,
							cursor: "pointer"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: locked,
							disabled: busyNow,
							onChange: (event) => {
								toggleLock(event.target.checked);
							},
							"aria-label": tr("proxyLock")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: { fontWeight: 500 },
							children: busy === "lock" ? tr("proxySaving") : tr("proxyLock")
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: {
							margin: "-4px 0 0",
							fontSize: "0.82em",
							color: MUTED
						},
						children: locked ? tr("proxyLockedHint") : tr("proxyUnlockedHint")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							alignItems: "center",
							gap: 8,
							flexWrap: "wrap"
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								style: {
									display: "flex",
									alignItems: "center",
									gap: 6,
									fontSize: "0.86em",
									color: MUTED
								},
								children: [tr("proxyPort"), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "number",
									min: 1,
									max: 65535,
									step: 1,
									value: portText,
									disabled: running || busyNow || locked,
									onChange: (event) => {
										setPortText(event.target.value);
									},
									style: inputStyle,
									"aria-label": tr("proxyPort")
								})]
							}),
							running ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									post(PROXY_STOP_PATH, {}, "stop");
								},
								disabled: busyNow || locked,
								title: locked ? tr("proxyLockedHint") : void 0,
								style: busyNow || locked ? {
									...buttonStyle,
									...disabledStyle
								} : buttonStyle,
								children: busy === "stop" ? tr("proxyStopping") : tr("proxyStop")
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								onClick: () => {
									post(PROXY_START_PATH, { port: Number(portText) }, "start");
								},
								disabled: busyNow,
								style: busyNow ? {
									...buttonStyle,
									...disabledStyle
								} : buttonStyle,
								children: busy === "start" ? tr("proxyStarting") : tr("proxyStart")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									fontSize: "0.86em",
									color: running ? SUCCESS : MUTED
								},
								children: running ? tr("proxyRunning") + " · " + (proxy.host ?? "0.0.0.0") + ":" + String(proxy.port) : tr("proxyStopped")
							})
						]
					}),
					shownError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						role: "alert",
						style: {
							...noticeStyle,
							borderColor: "var(--dsw-color-danger, #dc2626)"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: tr("proxyError") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								fontSize: "0.88em",
								color: "var(--dsw-color-muted, #6b7280)"
							},
							children: shownError
						})]
					}),
					running && fixedPort !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							flexDirection: "column",
							gap: 8
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style: {
									margin: 0,
									fontSize: "0.86em",
									color: "var(--dsw-color-muted, #6b7280)"
								},
								children: tr("proxyWarning")
							}),
							lanUrls.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: {
									display: "flex",
									flexDirection: "column",
									gap: 6
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										fontSize: "0.82em",
										fontWeight: 500,
										color: "var(--dsw-color-muted, #6b7280)"
									},
									children: tr("proxyLanUrls")
								}), lanUrls.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UrlRow, {
									url: item.url,
									copyText: props.copyLabel(item.field),
									onCopy: () => {
										props.copyField(item.field, item.url);
									}
								}, item.field))]
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style: {
									margin: 0,
									fontSize: "0.86em",
									color: "var(--dsw-color-muted, #6b7280)"
								},
								children: tr("proxyNoLan")
							}),
							localUrl !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								style: {
									display: "flex",
									flexDirection: "column",
									gap: 6
								},
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									style: {
										fontSize: "0.82em",
										fontWeight: 500,
										color: "var(--dsw-color-muted, #6b7280)"
									},
									children: tr("proxyLocalUrl")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(UrlRow, {
									url: localUrl,
									copyText: props.copyLabel("proxy-local"),
									onCopy: () => {
										props.copyField("proxy-local", localUrl);
									}
								})]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style: {
									margin: 0,
									fontSize: "0.82em",
									color: "var(--dsw-color-muted, #6b7280)"
								},
								children: tr("proxyFirewallHint")
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: {
							margin: 0,
							fontSize: "0.8em",
							color: MUTED
						},
						children: tr("proxyNote")
					})
				]
			});
		}
		// src/client/section.tsx
		/**
		* dsh-lan-entry — Settings section component.
		*
		* Reads GET /api/dsh-lan-entry/info from the same origin with the session
		* cookie, masks the token by default, and offers copy / reveal / refresh.
		* The component never logs the payload and never writes it to storage.
		*/
		function asText(value) {
			return typeof value === "string" && value !== "" ? value : null;
		}
		function asPort(value) {
			return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 65535 ? value : null;
		}
		function normalizeProxy(raw) {
			const value = raw !== null && typeof raw === "object" ? raw : {};
			const port = asPort(value.port);
			const running = value.running === true && port !== null;
			return {
				running,
				port: running ? port : null,
				host: running && typeof value.host === "string" && value.host !== "" ? value.host : null,
				error: typeof value.error === "string" && value.error !== "" ? value.error : null
			};
		}
		function normalizeInfo(raw) {
			const value = raw !== null && typeof raw === "object" ? raw : {};
			const port = typeof value.port === "number" && Number.isFinite(value.port) ? value.port : null;
			const token = asText(value.token);
			const url = asText(value.url);
			const origin = asText(value.origin);
			const proxy = normalizeProxy(value.proxy);
			const lanAddresses = Array.isArray(value.lanAddresses) ? value.lanAddresses.filter((item) => typeof item === "string" && item !== "") : [];
			const defaultFixedPort = asPort(value.defaultFixedPort) ?? 34568;
			const lockValue = value.lock !== null && typeof value.lock === "object" ? value.lock : {};
			const lock = {
				locked: lockValue.locked === true,
				port: asPort(lockValue.port) ?? defaultFixedPort
			};
			if (value.available === true && port !== null && token !== null && url !== null) return {
				available: true,
				port,
				token,
				url,
				origin,
				proxy,
				lanAddresses,
				defaultFixedPort,
				lock
			};
			return {
				available: false,
				port: null,
				token: null,
				url: null,
				origin,
				proxy,
				lanAddresses,
				defaultFixedPort,
				lock
			};
		}
		async function writeClipboard(text) {
			const clipboard = typeof navigator === "undefined" ? void 0 : navigator.clipboard;
			if (clipboard !== void 0 && typeof clipboard.writeText === "function") {
				await clipboard.writeText(text);
				return;
			}
			if (typeof document === "undefined") throw new Error("clipboard is unavailable");
			const area = document.createElement("textarea");
			area.value = text;
			area.setAttribute("readonly", "");
			area.style.position = "fixed";
			area.style.top = "0";
			area.style.left = "0";
			area.style.opacity = "0";
			document.body.appendChild(area);
			area.focus();
			area.select();
			try {
				if (typeof document.execCommand !== "function" || !document.execCommand("copy")) throw new Error("copy command was rejected");
			} finally {
				area.remove();
			}
		}
		function Field(props) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "flex",
					flexDirection: "column",
					gap: 6
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					style: {
						fontSize: "0.82em",
						fontWeight: 500,
						color: MUTED
					},
					children: props.label
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						alignItems: "center",
						gap: 8,
						flexWrap: "wrap"
					},
					children: [props.children, props.actions]
				})]
			});
		}
		function Section(props) {
			const tr = typeof props.t === "function" ? props.t : translate;
			const [info, setInfo] = (0, react.useState)(null);
			const [loading, setLoading] = (0, react.useState)(true);
			const [error, setError] = (0, react.useState)(null);
			const [revealed, setRevealed] = (0, react.useState)(false);
			const [copy, setCopy] = (0, react.useState)(null);
			const alive = (0, react.useRef)(true);
			const copyTimer = (0, react.useRef)(null);
			const load = (0, react.useCallback)(async () => {
				setLoading(true);
				setError(null);
				try {
					const response = await fetch(INFO_PATH, {
						method: "GET",
						credentials: "same-origin",
						cache: "no-store",
						headers: { accept: "application/json" }
					});
					if (!response.ok) throw new Error("HTTP " + String(response.status));
					const payload = await response.json();
					if (alive.current) setInfo(normalizeInfo(payload));
				} catch (cause) {
					if (alive.current) setError(cause instanceof Error ? cause.message : String(cause));
				} finally {
					if (alive.current) setLoading(false);
				}
			}, []);
			(0, react.useEffect)(() => {
				alive.current = true;
				load();
				return () => {
					alive.current = false;
					if (copyTimer.current !== null) clearTimeout(copyTimer.current);
				};
			}, [load]);
			const copyField = (0, react.useCallback)(async (field, value) => {
				try {
					await writeClipboard(value);
					if (copyTimer.current !== null) clearTimeout(copyTimer.current);
					setCopy({
						field,
						ok: true
					});
					copyTimer.current = setTimeout(() => {
						setCopy(null);
						copyTimer.current = null;
					}, 1500);
				} catch {
					setCopy({
						field,
						ok: false
					});
				}
			}, []);
			const copyLabel = (field) => {
				if (copy === null || copy.field !== field) return tr("copy");
				return copy.ok ? tr("copied") : tr("copyFailed");
			};
			const available = info !== null && info.available;
			const port = available ? info.port : null;
			const token = available ? info.token : null;
			const url = available ? info.url : null;
			const ready = port !== null && token !== null && url !== null;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				style: {
					display: "flex",
					flexDirection: "column",
					gap: 16,
					color: TEXT,
					lineHeight: 1.5,
					maxWidth: 720
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						style: {
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: 12
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							style: {
								margin: 0,
								fontSize: "1.15em",
								fontWeight: 600
							},
							children: tr("title")
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => {
								load();
							},
							disabled: loading,
							style: loading ? {
								...buttonStyle,
								...disabledStyle
							} : buttonStyle,
							children: loading ? tr("refreshing") : tr("refresh")
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: {
							margin: 0,
							fontSize: "0.9em",
							color: MUTED
						},
						children: tr("description")
					}),
					error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						role: "alert",
						style: {
							...noticeStyle,
							borderColor: "var(--dsw-color-danger, #dc2626)"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: tr("loadError") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								color: "var(--dsw-color-muted, #6b7280)",
								fontSize: "0.88em"
							},
							children: error
						})]
					}),
					info === null && loading && error === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							color: "var(--dsw-color-muted, #6b7280)",
							fontSize: "0.9em"
						},
						children: tr("refreshing")
					}),
					info !== null && !info.available && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: noticeStyle,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: tr("unavailable") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								color: "var(--dsw-color-muted, #6b7280)",
								fontSize: "0.9em"
							},
							children: tr("unavailableHint")
						})]
					}),
					info !== null && ready && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "flex",
							flexDirection: "column",
							gap: 14
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Field, {
								label: tr("port"),
								actions: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										copyField("port", String(port));
									},
									style: buttonStyle,
									"aria-label": tr("copy") + " " + tr("port"),
									children: copyLabel("port")
								}),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: {
										...valueStyle,
										fontSize: "1.4em",
										fontWeight: 600,
										flex: "0 1 auto"
									},
									children: String(port)
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Field, {
								label: tr("token"),
								actions: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										setRevealed((value) => !value);
									},
									style: buttonStyle,
									"aria-pressed": revealed,
									children: revealed ? tr("hide") : tr("show")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										copyField("token", token);
									},
									style: buttonStyle,
									"aria-label": tr("copy") + " " + tr("token"),
									children: copyLabel("token")
								})] }),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: {
										...valueStyle,
										letterSpacing: revealed ? "0.02em" : "0.1em"
									},
									children: revealed ? token : tr("masked")
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style: {
									margin: "-8px 0 0",
									fontSize: "0.82em",
									color: "var(--dsw-color-muted, #6b7280)"
								},
								children: tr("secretWarning")
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Field, {
								label: tr("url"),
								actions: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									onClick: () => {
										copyField("url", url);
									},
									style: buttonStyle,
									"aria-label": tr("copy") + " " + tr("url"),
									children: copyLabel("url")
								}),
								children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									style: valueStyle,
									children: url
								})
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ProxyPanel, {
								info,
								tr,
								copyField: (field, value) => {
									copyField(field, value);
								},
								copyLabel,
								onRefresh: load
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						style: {
							margin: 0,
							fontSize: "0.82em",
							color: MUTED
						},
						children: tr("onlyDisplayNote")
					})
				]
			});
		}
		// src/client/index.tsx
		/**
		* dsh-lan-entry — browser half.
		*
		* Registers the zh/en dictionaries and contributes one entry to the
		* `settings.section` slot (id `dsh-lan-entry`, order 55). The registration is
		* done at apply time inside the slot's own inject factory, the pattern used by
		* the shipped client plugins on DSH 0.3.0-rc.5.
		*/
		const name = "dsh-lan-entry";
		const inject = ["slots", "locale"];
		function apply(ctx) {
			if (ctx.locale !== void 0) {
				if (typeof ctx.locale.bind === "function") setTranslate(ctx.locale.bind(NS));
				if (typeof ctx.locale.register === "function") ctx.locale.register(NS, dictionaries);
			}
			const slots = ctx.slots;
			if (slots === void 0) throw new Error("dsh-lan-entry: slots service is unavailable");
			slots.inject("settings.section", function* () {
				yield slots.register({
					name: "settings.section",
					id: NS,
					order: 55,
					label: () => translate("title"),
					locale: NS
				}, Section);
			});
		}
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map