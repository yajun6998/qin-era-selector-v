(() => {
    'use strict';

    const MODULE = 'qin-era-selector';
    const META_KEY = 'qinEraSelector';
    const PROMPT_KEY = 'qinEraSelectorPrompt';

    const ERAS = {
        '1': { title: '壹·邯郸幼质', range: '前259—前251年', ages: '嬴政1—8岁' },
        '2': { title: '贰·咸阳宫闱', range: '前250—前239年', ages: '嬴政9—20岁' },
        '3': { title: '叁·雍城加冠', range: '前238—前231年', ages: '嬴政21—28岁' },
        '4': { title: '肆·兼并六国', range: '前230—前222年', ages: '嬴政29—37岁' },
        '5': { title: '伍·称始皇帝', range: '前221—前215年', ages: '嬴政38—44岁' },
        '6': { title: '陆·巡幸沙丘', range: '前214—前210年', ages: '嬴政45—49岁' },
    };

    function getContext() {
        return globalThis.SillyTavern?.getContext?.();
    }

    function getEraFromElement(element) {
        const button = element?.closest?.('[data-era]');
        if (!button) return null;
        const id = String(button.dataset.era || '').trim();
        return ERAS[id] ? { id, ...ERAS[id] } : null;
    }

    function getCurrentSelection() {
        const context = getContext();
        const saved = context?.chatMetadata?.[META_KEY];
        if (!saved || typeof saved !== 'object') return null;

        if (saved.mode === 'custom') {
            return saved.customText ? saved : null;
        }

        if (saved.mode === 'era' && ERAS[String(saved.id)]) {
            return saved;
        }

        // 兼容旧保存数据
        if (saved.id === 'custom' && saved.customText) return saved;
        if (ERAS[String(saved.id)]) {
            return { ...saved, mode: 'era', customText: '' };
        }
        return null;
    }

    function buildMarker(selection) {
        if (selection.mode === 'custom') {
            return `【本局时序：自由年代（玩家指定）；玩家指定年份/事件：${selection.customText}。请优先严格按照玩家指定年份与事件展开；若指定内容与原时序范围不同，以玩家指定为准，并合理衔接秦史背景。不得擅自替玩家决定身份、出身或行为。】`;
        }

        return `【本局时序：${selection.title}；年份范围：${selection.range}；对应年龄：${selection.ages}。玩家未另行指定具体年份，请在此范围内随机选择合理年份展开；不得擅自替玩家决定身份、出身或行为。】`;
    }

    function syncExtensionPrompt(selection) {
        const context = getContext();
        if (typeof context?.setExtensionPrompt !== 'function') return;
        const value = selection ? buildMarker(selection) : '';
        try {
            context.setExtensionPrompt(PROMPT_KEY, value, 1, 0, false);
        } catch (error) {
            console.warn('[嬴政时序选择器] setExtensionPrompt 调用失败：', error);
        }
    }

    function paintSelection() {
        const selection = getCurrentSelection();
        const isEraMode = selection?.mode === 'era';

        document.querySelectorAll('[data-era]').forEach((button) => {
            const selected = Boolean(
                isEraMode && String(button.dataset.era) === String(selection.id)
            );
            button.classList.toggle('qin-era-selected', selected);
            button.setAttribute('aria-pressed', selected ? 'true' : 'false');
        });
    }

    function findCustomInput(target) {
        const scope = target?.closest?.('.mes_text, .mes, #chat') || document;
        const inputs = Array.from(scope.querySelectorAll('input, textarea')).filter((el) => {
            if (!el || el.disabled || el.readOnly) return false;
            if (el.id === 'send_textarea' || el.closest('#send_form')) return false;
            const type = (el.getAttribute('type') || 'text').toLowerCase();
            if (el.tagName === 'INPUT' && !['text', 'search', ''].includes(type)) return false;
            return true;
        });

        return (
            inputs.find((el) => {
                const hint = `${el.placeholder || ''} ${el.getAttribute('aria-label') || ''} ${el.value || ''}`;
                return /年|岁|事件|前\d+/.test(hint);
            }) ||
            inputs[0] ||
            null
        );
    }

    function isConfirmButton(target) {
        let el = target;
        for (let i = 0; i < 5 && el && el !== document.body; i++) {
            if (el.nodeType === 1) {
                if (el.tagName === 'INPUT' && /朱砂允诺|允诺/.test(el.value || '')) return true;
                const text = (el.textContent || '').replace(/\s+/g, '');
                if (text.includes('朱砂允诺')) return true;
            }
            el = el.parentElement;
        }
        return false;
    }

    function getInputRawValue(input) {
        if (!input) return '';
        return String(input.value || '').trim();
    }

    function resetCustomInput(input) {
        if (!input) return;
        input.dataset.qinEdited = '0';
        input.value = String(input.defaultValue || '');
    }

    async function persistSelection(selection, immediate = false) {
        const context = getContext();
        if (!context?.chatMetadata) return;

        context.chatMetadata[META_KEY] = selection;

        try {
            if (immediate && typeof context.saveMetadata === 'function') {
                await context.saveMetadata();
            } else if (typeof context.saveMetadataDebounced === 'function') {
                context.saveMetadataDebounced();
            } else if (typeof context.saveMetadata === 'function') {
                await context.saveMetadata();
            }
        } catch (error) {
            console.warn('[嬴政时序选择器] 保存状态失败：', error);
        }

        syncExtensionPrompt(getCurrentSelection());
        paintSelection();
    }

    async function selectEra(era, button) {
        const input = findCustomInput(button);
        resetCustomInput(input);

        const selection = {
            mode: 'era',
            id: era.id,
            title: era.title,
            range: era.range,
            ages: era.ages,
            customText: '',
            selectedAt: Date.now(),
        };

        await persistSelection(selection, true);
        console.info(`[嬴政时序选择器] 已选择时序：${era.title}（${era.range}）`);
    }

    async function activateCustomInput(input) {
        if (!input) return;
        const text = getInputRawValue(input);

        // 只要在白框里输入，就自动取消六大时序的选择
        document.querySelectorAll('[data-era]').forEach((button) => {
            button.classList.remove('qin-era-selected');
            button.setAttribute('aria-pressed', 'false');
        });

        if (!text) {
            const context = getContext();
            if (context?.chatMetadata) {
                delete context.chatMetadata[META_KEY];
                if (typeof context.saveMetadataDebounced === 'function') {
                    context.saveMetadataDebounced();
                } else if (typeof context.saveMetadata === 'function') {
                    await context.saveMetadata();
                }
            }
            syncExtensionPrompt(null);
            return;
        }

        const selection = {
            mode: 'custom',
            id: 'custom',
            title: '自由时序',
            range: '以玩家指定为准',
            ages: '按玩家指定年份推算',
            customText: text,
            selectedAt: Date.now(),
        };

        await persistSelection(selection, false);
    }

    async function handleConfirm(target) {
        const context = getContext();
        if (!context?.chatMetadata) return;

        const input = findCustomInput(target);
        const selection = getCurrentSelection();

        // 当前是自定义模式：以白框内容为准，不用时序区间
        if (selection?.mode === 'custom') {
            const text = getInputRawValue(input) || selection.customText;
            if (!text) return;
            selection.customText = text;
            selection.selectedAt = Date.now();
            await persistSelection(selection, true);
            console.info(`[嬴政时序选择器] 已确认自由年份：${text}`);
            return;
        }

        // 当前是时序模式：忽略白框，按所选时序范围随机
        if (selection?.mode === 'era') {
            selection.customText = '';
            selection.selectedAt = Date.now();
            await persistSelection(selection, true);
            console.info(`[嬴政时序选择器] 已确认时序：${selection.title}`);
            return;
        }

        // 没点时序、也没进入自定义状态，但白框有手动输入：按自定义处理
        const text = getInputRawValue(input);
        if (text) {
            await activateCustomInput(input);
            const custom = getCurrentSelection();
            if (custom) await persistSelection(custom, true);
        }
    }

    function onDocumentClick(event) {
        const era = getEraFromElement(event.target);
        if (era) {
            event.preventDefault();
            event.stopPropagation();
            selectEra(era, event.target).catch((error) =>
                console.error('[嬴政时序选择器] 保存时序失败：', error)
            );
            return;
        }

        if (isConfirmButton(event.target)) {
            handleConfirm(event.target).catch((error) =>
                console.error('[嬴政时序选择器] 确认失败：', error)
            );
        }
    }

    function onDocumentInput(event) {
        const input = event.target;
        if (!input?.matches?.('input, textarea')) return;
        if (input.id === 'send_textarea' || input.closest('#send_form')) return;

        input.dataset.qinEdited = '1';
        activateCustomInput(input).catch((error) =>
            console.error('[嬴政时序选择器] 更新自定义年份失败：', error)
        );
    }

    globalThis.qinEraSelectorInterceptor = async function (chat) {
        const selection = getCurrentSelection();
        if (!selection || !Array.isArray(chat) || chat.length === 0) return;

        const context = getContext();
        if (typeof context?.setExtensionPrompt === 'function') {
            syncExtensionPrompt(selection);
            return;
        }

        let lastUser = null;
        for (let i = chat.length - 1; i >= 0; i--) {
            if (chat[i]?.is_user) {
                lastUser = chat[i];
                break;
            }
        }
        if (!lastUser || typeof lastUser.mes !== 'string') return;

        const marker = buildMarker(selection);
        lastUser.mes = lastUser.mes.replace(/\n*【本局时序：[^】]*】/g, '');
        lastUser.mes = `${lastUser.mes}\n\n${marker}`;
    };

    globalThis.qinEraSelectorInit = function () {
        if (document.documentElement.dataset.qinEraSelectorBound === '1') return;
        document.documentElement.dataset.qinEraSelectorBound = '1';

        document.addEventListener('click', onDocumentClick, true);
        document.addEventListener('input', onDocumentInput, true);
        paintSelection();
        syncExtensionPrompt(getCurrentSelection());

        const context = getContext();
        const events = context?.eventTypes || globalThis.event_types;
        if (context?.eventSource?.on && events?.CHAT_CHANGED) {
            context.eventSource.on(events.CHAT_CHANGED, () => {
                setTimeout(() => {
                    paintSelection();
                    syncExtensionPrompt(getCurrentSelection());
                }, 100);
            });
        }

        let timer = null;
        const observer = new MutationObserver(() => {
            if (timer) return;
            timer = setTimeout(() => {
                timer = null;
                paintSelection();
            }, 150);
        });

        if (document.body) {
            observer.observe(document.body, { childList: true, subtree: true });
        }

        console.info('[嬴政时序选择器] 已启用（时序/自定义年份二选一）。');
    };

    if (document.readyState === 'loading') {
        document.addEventListener(
            'DOMContentLoaded',
            () => globalThis.qinEraSelectorInit(),
            { once: true }
        );
    } else {
        globalThis.qinEraSelectorInit();
    }
})();
