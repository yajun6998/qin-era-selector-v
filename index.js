(() => {
    'use strict';

    const META_KEY = 'qinEraSelector';
    const PROMPT_KEY = 'qinEraSelectorPrompt';

    const ERAS = {
        '1': { title: '壹·邯郸幼质', fullTitle: '时序 壹 · 邯郸幼质 · 市井隐避', range: '前259—前251年', ages: '嬴政1—8岁' },
        '2': { title: '贰·咸阳宫闱', fullTitle: '时序 贰 · 咸阳宫闱 · 少年秦王', range: '前250—前239年', ages: '嬴政9—20岁' },
        '3': { title: '叁·雍城加冠', fullTitle: '时序 叁 · 雍城加冠 · 亲政经略', range: '前238—前231年', ages: '嬴政21—28岁' },
        '4': { title: '肆·兼并六国', fullTitle: '时序 肆 · 铁骑席卷 · 兼并六国', range: '前230—前222年', ages: '嬴政29—37岁' },
        '5': { title: '伍·称始皇帝', fullTitle: '时序 伍 · 称始皇帝 · 帝国规制', range: '前221—前215年', ages: '嬴政38—44岁' },
        '6': { title: '陆·巡幸沙丘', fullTitle: '时序 陆 · 巡幸万里 · 沙丘终章', range: '前214—前210年', ages: '嬴政45—49岁' },
    };

    function getContext() {
        return globalThis.SillyTavern?.getContext?.();
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function findCustomInput(target) {
        if (target) {
            const scope = target.closest?.('.mes_text, .mes, #chat');
            const local = scope?.querySelector?.('#custom_era_val, .custom-era-input');
            if (local) return local;
        }
        return document.getElementById('custom_era_val') ||
            document.querySelector('.custom-era-input');
    }

    function getRadioByEraId(id) {
        return document.getElementById(`era${id}`) ||
            document.querySelector(`input[name="era_select"][id="era${id}"]`);
    }

    function getCheckedEraId() {
        const checked = document.querySelector('input[name="era_select"]:checked');
        if (checked) {
            const m = /^era(\d)$/.exec(checked.id || '');
            if (m && ERAS[m[1]]) return m[1];
        }

        const selectedBox = document.querySelector('.choice-box.qin-era-selected[data-era]');
        if (selectedBox && ERAS[String(selectedBox.dataset.era)]) {
            return String(selectedBox.dataset.era);
        }
        return null;
    }

    function buildMarker(selection) {
        if (selection.mode === 'custom') {
            return `【本局时序：自由年代（玩家指定）；玩家指定年份/事件：${selection.customText}。请优先严格按照玩家指定年份与事件展开；若指定内容与原时序范围不同，以玩家指定为准，并合理衔接秦史背景。不得擅自替玩家决定身份、出身或行为。】`;
        }

        return `【本局时序：${selection.fullTitle || selection.title}；年份范围：${selection.range}；对应年龄：${selection.ages}。玩家未另行指定具体年份，请在此范围内随机选择合理年份展开；不得擅自替玩家决定身份、出身或行为。】`;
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

    function paintSelection(selection) {
        const activeId = selection?.mode === 'era' ? String(selection.id) : null;

        document.querySelectorAll('.choice-box[data-era], [data-era]').forEach((box) => {
            const id = String(box.dataset.era);
            const isSelected = activeId === id;
            box.classList.toggle('qin-era-selected', isSelected);
            box.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        });

        // 同步原生单选框状态，保证角色卡自带 onclick 也能读到正确 checked
        document.querySelectorAll('input[name="era_select"]').forEach((radio) => {
            const m = /^era(\d)$/.exec(radio.id || '');
            const id = m ? m[1] : null;
            radio.checked = Boolean(id && activeId === id);
        });
    }

    function saveMetadata(immediate = false) {
        const context = getContext();
        if (!context) return;

        try {
            if (immediate && typeof context.saveMetadata === 'function') {
                Promise.resolve(context.saveMetadata()).catch((e) =>
                    console.warn('[嬴政时序选择器] saveMetadata 失败：', e)
                );
            } else if (typeof context.saveMetadataDebounced === 'function') {
                context.saveMetadataDebounced();
            } else if (typeof context.saveMetadata === 'function') {
                Promise.resolve(context.saveMetadata()).catch((e) =>
                    console.warn('[嬴政时序选择器] saveMetadata 失败：', e)
                );
            }
        } catch (e) {
            console.warn('[嬴政时序选择器] 保存元数据异常：', e);
        }
    }

    function applySelection(selection, immediate = false) {
        const context = getContext();
        if (context?.chatMetadata) {
            if (selection) {
                context.chatMetadata[META_KEY] = selection;
            } else {
                delete context.chatMetadata[META_KEY];
            }
        }
        syncExtensionPrompt(selection);
        paintSelection(selection);
        saveMetadata(immediate);
    }

    function clearRadios() {
        document.querySelectorAll('input[name="era_select"]').forEach((radio) => {
            radio.checked = false;
        });
    }

    function clearCustomInputs() {
        document.querySelectorAll('#custom_era_val, .custom-era-input').forEach((input) => {
            if ('value' in input) input.value = '';
        });
    }

    function clearResultBox() {
        const res = document.getElementById('seal_res');
        if (res) res.innerHTML = '';
    }

    function selectEraById(id, target) {
        const era = ERAS[String(id)];
        if (!era) return;

        const radio = getRadioByEraId(id);
        if (radio) radio.checked = true;

        clearCustomInputs();

        const selection = {
            mode: 'era',
            id: String(id),
            title: era.title,
            fullTitle: era.fullTitle,
            range: era.range,
            ages: era.ages,
            customText: '',
            selectedAt: Date.now(),
        };

        applySelection(selection, true);
        console.info(`[嬴政时序选择器] 已选择时序：${era.fullTitle}`);
    }

    function handleCustomInput(input) {
        if (!input) return;
        const text = String(input.value || '').trim();

        if (!text) {
            const checkedId = getCheckedEraId();
            if (checkedId) {
                selectEraById(checkedId, input);
            } else {
                applySelection(null, false);
            }
            return;
        }

        // 白框有字时，强制取消六大时序勾选和高亮
        clearRadios();

        const selection = {
            mode: 'custom',
            id: 'custom',
            title: '自由时序',
            fullTitle: '自由生平 · 岁月随心',
            range: '以玩家指定为准',
            ages: '按玩家指定年份推算',
            customText: text,
            selectedAt: Date.now(),
        };

        applySelection(selection, false);
    }

    function handleConfirm(target) {
        const input = findCustomInput(target);
        const customVal = String(input?.value || '').trim();
        const resBox = document.getElementById('seal_res');

        // 二选一：白框有内容，强制走自定义并取消时序
        if (customVal.length > 0) {
            clearRadios();

            const selection = {
                mode: 'custom',
                id: 'custom',
                title: '自由时序',
                fullTitle: '自由生平 · 岁月随心',
                range: '以玩家指定为准',
                ages: '按玩家指定年份推算',
                customText: customVal,
                selectedAt: Date.now(),
            };

            applySelection(selection, true);

            if (resBox) {
                resBox.innerHTML = `【朱砂已落 · 自定岁月成契】已定格专属节点：「${escapeHtml(customVal)}」。大秦长卷以此起笔，请于下方输入框发送您的初度言行，嬴政即刻入戏！`;
            }

            console.info(`[嬴政时序选择器] 已确认自定义年份/事件：${customVal}`);
            return;
        }

        // 白框为空，走选中的时序
        const checkedId = getCheckedEraId();
        if (checkedId && ERAS[checkedId]) {
            const era = ERAS[checkedId];
            const radio = getRadioByEraId(checkedId);
            if (radio) radio.checked = true;

            const selection = {
                mode: 'era',
                id: checkedId,
                title: era.title,
                fullTitle: era.fullTitle,
                range: era.range,
                ages: era.ages,
                customText: '',
                selectedAt: Date.now(),
            };

            applySelection(selection, true);

            if (resBox) {
                resBox.innerHTML = `【朱砂已落 · 随机匹配成契】已选定：${escapeHtml(era.fullTitle)}（标识 data-era="${checkedId}"）。长卷随机舒展，请直接在下方输入框发送您的初度言行，嬴政即刻入戏！`;
            }

            console.info(`[嬴政时序选择器] 已确认时序：${era.fullTitle}`);
            return;
        }

        applySelection(null, true);
        if (resBox) {
            resBox.innerHTML = '【请定格机缘】请在上方六大时序中择一点击，或于上方白框内键入具体年份，二择其一后方可落印成契。';
        }
    }

    function handleReset() {
        clearRadios();
        clearCustomInputs();
        clearResultBox();
        applySelection(null, true);
        console.info('[嬴政时序选择器] 已重置选择。');
    }

    function isConfirmButton(el) {
        if (!el?.closest) return false;
        const btn = el.closest('.cinnabar-seal-btn, button');
        if (!btn) return false;
        return (btn.textContent || '').replace(/\s+/g, '').includes('朱砂允诺');
    }

    function isResetLink(el) {
        if (!el?.closest) return false;
        const link = el.closest('.reset-link, a, span');
        if (!link) return false;
        return (link.textContent || '').replace(/\s+/g, '') === '重置选择';
    }

    function onDocumentClick(event) {
        const target = event.target;
        if (!target) return;

        const eraBox = target.closest?.('.choice-box[data-era], [data-era]');
        if (eraBox) {
            const id = String(eraBox.dataset.era || '').trim();
            if (ERAS[id]) {
                selectEraById(id, eraBox);
                return;
            }
        }

        if (isConfirmButton(target)) {
            handleConfirm(target);
            return;
        }

        if (isResetLink(target)) {
            handleReset();
        }
    }

    function onDocumentInput(event) {
        const target = event.target;
        if (!target) return;
        if (target.id === 'send_textarea' || target.closest?.('#send_form')) return;

        if (target.id === 'custom_era_val' || target.matches?.('.custom-era-input')) {
            handleCustomInput(target);
        }
    }

    function onDocumentChange(event) {
        const target = event.target;
        if (!target) return;

        if (target.name === 'era_select' && target.checked) {
            const m = /^era(\d)$/.exec(target.id || '');
            if (m && ERAS[m[1]]) {
                selectEraById(m[1], target);
            }
        }
    }

    function getCurrentSelectionFromMetaOrDom() {
        const context = getContext();
        const saved = context?.chatMetadata?.[META_KEY];
        if (saved && typeof saved === 'object') {
            if (saved.mode === 'custom' && saved.customText) return saved;
            if (saved.mode === 'era' && ERAS[String(saved.id)]) return saved;
        }

        const input = findCustomInput(null);
        const customVal = String(input?.value || '').trim();
        if (customVal) {
            return {
                mode: 'custom',
                id: 'custom',
                title: '自由时序',
                fullTitle: '自由生平 · 岁月随心',
                range: '以玩家指定为准',
                ages: '按玩家指定年份推算',
                customText: customVal,
                selectedAt: Date.now(),
            };
        }

        const checkedId = getCheckedEraId();
        if (checkedId && ERAS[checkedId]) {
            const era = ERAS[checkedId];
            return {
                mode: 'era',
                id: checkedId,
                title: era.title,
                fullTitle: era.fullTitle,
                range: era.range,
                ages: era.ages,
                customText: '',
                selectedAt: Date.now(),
            };
        }

        return null;
    }

    globalThis.qinEraSelectorInterceptor = async function (chat) {
        const selection = getCurrentSelectionFromMetaOrDom();
        if (!selection) return;

        const context = getContext();
        if (typeof context?.setExtensionPrompt === 'function') {
            syncExtensionPrompt(selection);
            return;
        }

        if (!Array.isArray(chat) || chat.length === 0) return;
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
        document.addEventListener('change', onDocumentChange, true);

        const current = getCurrentSelectionFromMetaOrDom();
        paintSelection(current);
        syncExtensionPrompt(current);

        const context = getContext();
        const events = context?.eventTypes || globalThis.event_types;
        if (context?.eventSource?.on && events?.CHAT_CHANGED) {
            context.eventSource.on(events.CHAT_CHANGED, () => {
                setTimeout(() => {
                    const sel = getCurrentSelectionFromMetaOrDom();
                    paintSelection(sel);
                    syncExtensionPrompt(sel);
                }, 100);
            });
        }

        console.info('[嬴政时序选择器] 已启用（已适配 #custom_era_val 与 .cinnabar-seal-btn，二选一互斥）。');
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => globalThis.qinEraSelectorInit(), { once: true });
    } else {
        globalThis.qinEraSelectorInit();
    }
})();
