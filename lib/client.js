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
			description: "这里显示当前桌面宿主的网页入口。桌面端只监听 127.0.0.1；手机或局域网访问需自行用 SSH 隧道 / 代理转发后，使用下面的端口与 token。",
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
			onlyDisplayNote: "本插件仅显示入口信息：不修改监听地址，不做端口转发，也不会自动暴露网络。",
			secretWarning: "token 相当于登录凭据，请勿分享给不信任的人。",
			masked: "••••••••••••"
		};
		const dictionaries = {
			zh,
			en: {
				title: "LAN entry",
				description: "This page shows the current desktop host's web entry. The desktop host listens only on 127.0.0.1; to reach it from a phone or your LAN, forward it yourself (SSH tunnel or proxy) and use the port and token below.",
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
				onlyDisplayNote: "This plugin only displays the entry info. It does not change the listen address, forward ports, or expose anything to the network.",
				secretWarning: "The token is a login credential — do not share it with anyone you do not trust.",
				masked: "••••••••••••"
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
		// src/client/section.tsx
		/**
		* dsh-lan-entry — Settings section component.
		*
		* Reads GET /api/dsh-lan-entry/info from the same origin with the session
		* cookie, masks the token by default, and offers copy / reveal / refresh.
		* The component never logs the payload and never writes it to storage.
		*/
		const TEXT = "var(--dsw-color-text, inherit)";
		const MUTED = "var(--dsw-color-muted, #6b7280)";
		const BORDER = "var(--dsw-color-border, rgba(127, 127, 127, 0.3))";
		const SURFACE = "var(--dsw-color-surface, rgba(127, 127, 127, 0.06))";
		const DANGER = "var(--dsw-color-danger, #dc2626)";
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
		function asText(value) {
			return typeof value === "string" && value !== "" ? value : null;
		}
		function normalizeInfo(raw) {
			const value = raw !== null && typeof raw === "object" ? raw : {};
			const port = typeof value.port === "number" && Number.isFinite(value.port) ? value.port : null;
			const token = asText(value.token);
			const url = asText(value.url);
			const origin = asText(value.origin);
			if (value.available === true && port !== null && token !== null && url !== null) return {
				available: true,
				port,
				token,
				url,
				origin
			};
			return {
				available: false,
				port: null,
				token: null,
				url: null,
				origin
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
							borderColor: DANGER
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: tr("loadError") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								color: MUTED,
								fontSize: "0.88em"
							},
							children: error
						})]
					}),
					info === null && loading && error === null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						style: {
							color: MUTED,
							fontSize: "0.9em"
						},
						children: tr("refreshing")
					}),
					info !== null && !info.available && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: noticeStyle,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: tr("unavailable") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: {
								color: MUTED,
								fontSize: "0.9em"
							},
							children: tr("unavailableHint")
						})]
					}),
					ready && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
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
									color: MUTED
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