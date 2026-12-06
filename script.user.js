// ==UserScript==
// @name         移除超星鼠标监听
// @name:en      Remove-ChaoXing-Listeners
// @version      1.1.0
// @description  处理学习通播放器的鼠标移出暂停和浏览器内的多开暂停
// @author       UE-DND
// @homepage     https://github.com/CQUT-OpenProject/Remove-ChaoXing-Listeners
// @license      MIT
// @match        https://*.chaoxing.com/*
// @grant        none
// @run-at       document-start
// @sandbox      raw
// ==/UserScript==

(function () {
    'use strict';

    const CONFIG = {
        enableDebugLog: false,
        bypassMultiDeviceDetection: true // 关闭浏览器内的多开暂停
    };

    function log(message) {
        if (CONFIG.enableDebugLog) {
            console.debug(`[Remove-ChaoXing-Listeners] ${message}`);
        }
    }

    function isLegacyMonitorScript(element, value) {
        if (typeof value !== 'string' || !(element instanceof HTMLScriptElement)) {
            return false;
        }
        try {
            const url = new URL(value, element.baseURI);
            return url.origin === 'https://detect.chaoxing.com' && url.pathname === '/api/monitor';
        } catch {
            return false;
        }
    }

    function blockLegacyMonitorScript() {
        const scriptPrototype = HTMLScriptElement.prototype;
        const src = Object.getOwnPropertyDescriptor(scriptPrototype, 'src');
        const setAttribute = scriptPrototype.setAttribute;

        Object.defineProperty(scriptPrototype, 'src', {
            ...src,
            set(value) {
                if (isLegacyMonitorScript(this, value)) {
                    log('已拦截旧版多开检测脚本');
                    return;
                }
                src.set.apply(this, arguments);
            }
        });

        Object.defineProperty(scriptPrototype, 'setAttribute', {
            configurable: true,
            writable: true,
            value(name, value) {
                if (typeof name === 'string' && name.toLowerCase() === 'src' && isLegacyMonitorScript(this, value)) {
                    log('已拦截旧版多开检测脚本');
                    return;
                }
                return setAttribute.apply(this, arguments);
            }
        });
    }

    function installPlaybackAdapter() {
        const videojs = window.videojs;
        if (typeof videojs?.getPlugin !== 'function' ||
            typeof videojs.deregisterPlugin !== 'function' ||
            typeof videojs.registerPlugin !== 'function') {
            return false;
        }

        const pluginName = 'studyControl';
        const StudyControl = videojs.getPlugin(pluginName);
        if (typeof StudyControl !== 'function') {
            return false;
        }

        class AdaptedStudyControl extends StudyControl {
            constructor(player, options) {
                super(player, options?.enableSwitchWindow === 1
                    ? options
                    : { ...options, enableSwitchWindow: 1 });
            }

            singleton(player) {
                if (!CONFIG.bypassMultiDeviceDetection) {
                    return super.singleton(player);
                }
            }
        }

        videojs.deregisterPlugin(pluginName);
        try {
            videojs.registerPlugin(pluginName, AdaptedStudyControl);
            log('已适配学习通播放器');
        } catch (error) {
            videojs.registerPlugin(pluginName, StudyControl);
            log(`无法适配播放器的鼠标移出暂停：${error}`);
        }

        return true;
    }

    function onScriptLoad(event) {
        if (event.target instanceof HTMLScriptElement && installPlaybackAdapter()) {
            document.removeEventListener('load', onScriptLoad, true);
        }
    }

    if (/^\/ananas\/modules\/video\/index(?:_new)?\.html$/.test(location.pathname) && !installPlaybackAdapter()) {
        // 播放器扩展由独立脚本注册，课程播放器随后才会初始化。
        document.addEventListener('load', onScriptLoad, true);
    }

    if (CONFIG.bypassMultiDeviceDetection) {
        blockLegacyMonitorScript();
    }
})();
