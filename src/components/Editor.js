import { useEffect, useRef } from 'react';
import CodeMirror from 'codemirror';

import 'codemirror/lib/codemirror.css';
import 'codemirror/theme/dracula.css';

import 'codemirror/mode/javascript/javascript';
import 'codemirror/mode/python/python';
import 'codemirror/mode/clike/clike';

import 'codemirror/addon/edit/closebrackets';
import 'codemirror/addon/edit/matchbrackets';
import 'codemirror/addon/comment/comment';

import ACTIONS from '../actions/Actions';

const Editor = ({
    socketRef,
    roomId,
    language,
    onCodeChange,
}) => {
    const editorRef = useRef(null);
    const wrapperRef = useRef(null);

    const remoteCursorsRef = useRef({});
    const isRemoteChangeRef = useRef(false);

    // AI completion
    const completionTimerRef = useRef(null);
    const lastAIRequestRef = useRef(0);
    const completionCacheRef = useRef({});
    const ghostBookmarkRef = useRef(null);
    const ghostTextRef = useRef('');
    const ghostPositionRef = useRef(null);
    const acceptingSuggestionRef = useRef(false);

    // --------------------------------------------------
    // LANGUAGE
    // --------------------------------------------------

    const getLanguageMode = (lang) => {
        const value = String(
            lang || 'javascript'
        ).toLowerCase();

        if (value === 'python') {
            return 'python';
        }

        if (
            value === 'cpp' ||
            value === 'c++'
        ) {
            return 'text/x-c++src';
        }

        if (value === 'java') {
            return 'text/x-java';
        }

        return 'javascript';
    };

    // --------------------------------------------------
    // REMOTE CURSOR COLOR
    // --------------------------------------------------

    const getCursorColor = (socketId) => {
        let hash = 0;

        for (
            let i = 0;
            i < socketId.length;
            i++
        ) {
            hash =
                socketId.charCodeAt(i) +
                ((hash << 5) - hash);
        }

        const colors = [
            '#22c55e',
            '#38bdf8',
            '#f97316',
            '#e879f9',
            '#facc15',
            '#fb7185',
            '#a78bfa',
            '#2dd4bf',
        ];

        return colors[
            Math.abs(hash) %
                colors.length
        ];
    };

    // --------------------------------------------------
    // REMOVE GHOST TEXT
    // --------------------------------------------------

    const clearGhostText = () => {
        if (
            ghostBookmarkRef.current
        ) {
            ghostBookmarkRef.current.clear();
            ghostBookmarkRef.current = null;
        }

        ghostTextRef.current = '';
        ghostPositionRef.current = null;
    };

    // --------------------------------------------------
    // SHOW GHOST TEXT
    // --------------------------------------------------

    const showGhostText = (
        editor,
        suggestion
    ) => {
        if (!editor || !suggestion) {
            return;
        }

        clearGhostText();

        const cursor =
            editor.getCursor();

        const text =
            String(suggestion)
                .replace(
                    /^```[a-zA-Z0-9+#-]*\s*/,
                    ''
                )
                .replace(
                    /\s*```$/,
                    ''
                );

        if (!text.trim()) {
            return;
        }

        /*
         * We show the suggestion AFTER the
         * current cursor without changing
         * the actual editor content.
         */

        const widget =
            document.createElement('span');

        widget.className =
            'aiGhostText';

        widget.textContent = text;

        widget.style.color =
            'rgba(150, 150, 150, 0.65)';

        widget.style.opacity = '0.65';

        widget.style.pointerEvents =
            'none';

        widget.style.whiteSpace =
            'pre-wrap';

        widget.style.fontFamily =
            'inherit';

        widget.style.fontSize =
            'inherit';

        widget.style.fontStyle =
            'normal';

        widget.style.padding =
            '0';

        widget.style.margin =
            '0';

        widget.style.border =
            'none';

        widget.title =
            'Press Tab to accept • Esc to dismiss';

        ghostBookmarkRef.current =
            editor.setBookmark(
                cursor,
                {
                    widget,
                    insertLeft: true,
                }
            );

        ghostTextRef.current = text;

        ghostPositionRef.current = {
            line: cursor.line,
            ch: cursor.ch,
        };
    };

    // --------------------------------------------------
    // ACCEPT GHOST TEXT
    // --------------------------------------------------

    const acceptGhostText = (
        editor
    ) => {
        const suggestion =
            ghostTextRef.current;

        const position =
            ghostPositionRef.current;

        if (
            !suggestion ||
            !position
        ) {
            return false;
        }

        acceptingSuggestionRef.current =
            true;

        clearGhostText();

        editor.replaceRange(
            suggestion,
            position,
            position,
            '+ai-completion'
        );

        editor.setCursor({
            line:
                position.line +
                (
                    suggestion.match(
                        /\n/g
                    ) || []
                ).length,

            ch:
                suggestion.includes('\n')
                    ? suggestion.split(
                          '\n'
                      ).pop().length
                    : position.ch +
                      suggestion.length,
        });

        acceptingSuggestionRef.current =
            false;

        return true;
    };

    // --------------------------------------------------
    // UPDATE REMOTE CURSOR
    // --------------------------------------------------
const updateRemoteCursor = (
    socketId,
    cursor,
    username
) => {
    const editor = editorRef.current;

    if (!editor || !cursor || !wrapperRef.current) {
        return;
    }

    const layer =
        wrapperRef.current.querySelector(
            '.remoteCursorLayer'
        );

    if (!layer) {
        return;
    }

    const coords =
        editor.cursorCoords(
            cursor,
            'page'
        );

    let cursorElement =
        remoteCursorsRef.current[
            socketId
        ];

    if (!cursorElement) {
        cursorElement =
            document.createElement('div');

        cursorElement.className =
            'remoteCursor';

        const line =
            document.createElement('div');

        line.className =
            'remoteCursorLine';

        const label =
            document.createElement('div');

        label.className =
            'remoteCursorLabel';

        cursorElement.appendChild(line);
        cursorElement.appendChild(label);

        layer.appendChild(
            cursorElement
        );

        remoteCursorsRef.current[
            socketId
        ] = cursorElement;
    }

    const color =
        getCursorColor(socketId);

    /*
     * CodeMirror coordinates are relative
     * to the CodeMirror wrapper.
     *
     * Convert them to coordinates relative
     * to our remote cursor layer.
     */

    const editorWrapper =
        wrapperRef.current.querySelector(
            '.CodeMirror'
        );

    if (!editorWrapper) {
        return;
    }

   const layerRect =
    layer.getBoundingClientRect();

const left =
    coords.left -
    layerRect.left;

const top =
    coords.top -
    layerRect.top;

    cursorElement.style.left =
        `${left}px`;

    cursorElement.style.top =
        `${top}px`;

    const line =
        cursorElement.querySelector(
            '.remoteCursorLine'
        );

    const label =
        cursorElement.querySelector(
            '.remoteCursorLabel'
        );

    if (line) {
        line.style.background =
            color;
    }

    if (label) {
        label.style.background =
            color;

        label.textContent =
            username || 'User';
    }
};
  
    // --------------------------------------------------
    // REMOVE REMOTE CURSOR
    // --------------------------------------------------

    const removeRemoteCursor = (
        socketId
    ) => {
        const cursor =
            remoteCursorsRef.current[
                socketId
            ];

        if (cursor) {
            cursor.remove();

            delete remoteCursorsRef.current[
                socketId
            ];
        }
    };

    // --------------------------------------------------
    // AI COMPLETION
    // --------------------------------------------------

    const requestAICompletion = async (
        editor
    ) => {
        if (!editor) {
            return;
        }

        const code =
            editor.getValue();

        if (!code.trim()) {
            return;
        }

        const lang =
            String(
                language || 'javascript'
            ).toLowerCase();

        const cursor =
            editor.getCursor();

        const beforeCursor =
            code.slice(
                0,
                editor.indexFromPos(
                    cursor
                )
            );

        const context =
            beforeCursor.slice(
                -1500
            );

        const cacheKey =
            `${lang}:${context}`;

        // --------------------------------------------------
        // CACHE
        // --------------------------------------------------

        if (
            completionCacheRef.current[
                cacheKey
            ]
        ) {
            showGhostText(
                editor,
                completionCacheRef.current[
                    cacheKey
                ]
            );

            return;
        }

        // --------------------------------------------------
        // GEMINI COOLDOWN
        // --------------------------------------------------

        const now =
            Date.now();

        if (
            now -
                lastAIRequestRef.current <
            5000
        ) {
            return;
        }

        lastAIRequestRef.current =
            now;

        try {
            console.log(
                'Requesting AI code suggestion...'
            );

            const BACKEND_URL =
    process.env.REACT_APP_BACKEND_URL ||
    "http://localhost:2000";

const response =
    await fetch(
        `${BACKEND_URL}/ai/complete`,
        {
                        method: 'POST',

                        headers: {
                            'Content-Type':
                                'application/json',
                        },

                        body:
                            JSON.stringify({
                                code,
                                language:
                                    lang,
                            }),
                    }
                );

            if (!response.ok) {
                console.log(
                    'AI completion request failed:',
                    response.status
                );

                return;
            }

            const data =
                await response.json();

            console.log(
                'AI completion response:',
                data
            );

            /*
             * Support the common response
             * field names without changing
             * your backend.
             */

            const suggestion =
                data.completion ||
                data.suggestion ||
                data.text ||
                data.result ||
                '';

            if (
                !suggestion ||
                !String(
                    suggestion
                ).trim()
            ) {
                console.log(
                    'AI returned an empty suggestion.'
                );

                return;
            }

            const cleanedSuggestion =
                String(
                    suggestion
                )
                    .replace(
                        /^```[a-zA-Z0-9+#-]*\s*/,
                        ''
                    )
                    .replace(
                        /\s*```$/,
                        ''
                    )
                    .trim();

            if (
                !cleanedSuggestion
            ) {
                return;
            }

            completionCacheRef.current[
                cacheKey
            ] = cleanedSuggestion;

            /*
             * Make sure the user did not
             * move the cursor while the
             * request was running.
             */

            const latestCursor =
                editor.getCursor();

            if (
                latestCursor.line !==
                    cursor.line ||
                latestCursor.ch !==
                    cursor.ch
            ) {
                return;
            }

            showGhostText(
                editor,
                cleanedSuggestion
            );
        } catch (error) {
            console.log(
                'AI completion error:',
                error
            );
        }
    };

    // --------------------------------------------------
    // SCHEDULE AI COMPLETION
    // --------------------------------------------------

    const scheduleAICompletion = (
        editor
    ) => {
        if (
            completionTimerRef.current
        ) {
            clearTimeout(
                completionTimerRef.current
            );
        }

        completionTimerRef.current =
            setTimeout(() => {
                requestAICompletion(
                    editor
                );
            }, 600);
    };

    // --------------------------------------------------
    // EDITOR SETUP
    // --------------------------------------------------

    useEffect(() => {
        if (!wrapperRef.current) {
            return;
        }

        const textarea =
            document.createElement(
                'textarea'
            );

        const codeEditor =
            wrapperRef.current.querySelector(
                '.codeEditor'
            );

        if (!codeEditor) {
            return;
        }

        codeEditor.appendChild(
            textarea
        );

        const editor =
            CodeMirror.fromTextArea(
                textarea,
                {
                    mode:
                        getLanguageMode(
                            language
                        ),

                    theme:
                        'dracula',

                    lineNumbers:
                        true,

                    autoCloseBrackets:
                        true,

                    matchBrackets:
                        true,

                    lineWrapping:
                        true,

                    extraKeys: {
                        Tab: (
                            cm
                        ) => {
                            if (
                                ghostTextRef.current
                            ) {
                                acceptGhostText(
                                    cm
                                );

                                return;
                            }

                            cm.execCommand(
                                'indentMore'
                            );
                        },

                        Escape: (
                            cm
                        ) => {
                            clearGhostText(
                                cm
                            );
                        },

                        'Ctrl-Space': (
                            cm
                        ) => {
                            clearGhostText();

                            requestAICompletion(
                                cm
                            );
                        },

                        'Cmd-Space': (
                            cm
                        ) => {
                            clearGhostText();

                            requestAICompletion(
                                cm
                            );
                        },
                    },
                }
            );

        editorRef.current =
            editor;

        editor.setSize(
            '100%',
            '100%'
        );

        // --------------------------------------------------
        // CODE CHANGE
        // --------------------------------------------------

        const handleChange = (
            instance,
            change
        ) => {
            /*
             * When accepting an AI suggestion,
             * this change is still a real local
             * code change and should synchronize
             * with collaborators.
             */

            if (
                isRemoteChangeRef.current
            ) {
                return;
            }

            /*
             * Any normal typing invalidates
             * the old ghost suggestion.
             */

            if (
                change?.origin !==
                '+ai-completion'
            ) {
                clearGhostText();
            }

            const code =
                instance.getValue();

            if (onCodeChange) {
                onCodeChange(
                    code
                );
            }

            if (
                socketRef.current
            ) {
                socketRef.current.emit(
                    ACTIONS.CODE_CHANGE,
                    {
                        roomId,
                        code,
                    }
                );
            }

            /*
             * Do not immediately call AI
             * for the artificial change
             * caused by accepting a suggestion.
             */

            // Automatic AI completion disabled
        };

        editor.on(
            'change',
            handleChange
        );

        // --------------------------------------------------
        // CURSOR CHANGE
        // --------------------------------------------------

        const handleCursorActivity =
            (instance) => {
                /*
                 * Moving the cursor means
                 * the old ghost suggestion is
                 * no longer valid.
                 */

                if (
                    ghostPositionRef.current
                ) {
                    const current =
                        instance.getCursor();

                    const original =
                        ghostPositionRef.current;

                    if (
                        current.line !==
                            original.line ||
                        current.ch !==
                            original.ch
                    ) {
                        clearGhostText();
                    }
                }

                if (
                    !socketRef.current
                ) {
                    return;
                }

                const cursor =
                    instance.getCursor();

                socketRef.current.emit(
                    ACTIONS.CURSOR_CHANGE,
                    {
                        roomId,
                        cursor,
                    }
                );
            };

        editor.on(
            'cursorActivity',
            handleCursorActivity
        );

        // --------------------------------------------------
        // RECEIVE REMOTE CODE
        // --------------------------------------------------

        const handleCodeChange = ({
            code,
        }) => {
            if (
                code === undefined
            ) {
                return;
            }

            if (
                editor.getValue() ===
                code
            ) {
                return;
            }

            clearGhostText();

            const currentCursor =
                editor.getCursor();

            isRemoteChangeRef.current =
                true;

            editor.setValue(
                code
            );

            editor.setCursor(
                currentCursor
            );

            isRemoteChangeRef.current =
                false;

            if (onCodeChange) {
                onCodeChange(
                    code
                );
            }
        };

        // --------------------------------------------------
        // RECEIVE REMOTE CURSOR
        // --------------------------------------------------

        const handleCursorChange = ({
            socketId,
            cursor,
            username,
        }) => {
            if (
                !socketId ||
                !cursor
            ) {
                return;
            }

            updateRemoteCursor(
                socketId,
                cursor,
                username
            );
        };

        // --------------------------------------------------
        // REMOVE REMOTE CURSOR
        // --------------------------------------------------

        const handleDisconnected = ({
            socketId,
        }) => {
            removeRemoteCursor(
                socketId
            );
        };

        if (
            socketRef.current
        ) {
            socketRef.current.on(
                ACTIONS.CODE_CHANGE,
                handleCodeChange
            );

            socketRef.current.on(
                ACTIONS.CURSOR_CHANGE,
                handleCursorChange
            );

            socketRef.current.on(
                ACTIONS.DISCONNECTED,
                handleDisconnected
            );
        }

        // --------------------------------------------------
        // INITIAL REFRESH
        // --------------------------------------------------

        const refreshTimer =
            setTimeout(() => {
                editor.refresh();
            }, 100);

        // --------------------------------------------------
        // CLEANUP
        // --------------------------------------------------

        return () => {
            if (
                completionTimerRef.current
            ) {
                clearTimeout(
                    completionTimerRef.current
                );
            }

            clearGhostText();

            if (
                socketRef.current
            ) {
                socketRef.current.off(
                    ACTIONS.CODE_CHANGE,
                    handleCodeChange
                );

                socketRef.current.off(
                    ACTIONS.CURSOR_CHANGE,
                    handleCursorChange
                );

                socketRef.current.off(
                    ACTIONS.DISCONNECTED,
                    handleDisconnected
                );
            }

            Object.values(
                remoteCursorsRef.current
            ).forEach(
                (cursor) => {
                    cursor.remove();
                }
            );

            remoteCursorsRef.current =
                {};

            clearTimeout(
                refreshTimer
            );

            editor.toTextArea();

            editorRef.current =
                null;
        };

        // We intentionally initialize
        // this editor for the room only.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [roomId]);

    // --------------------------------------------------
    // UPDATE LANGUAGE
    // --------------------------------------------------

    useEffect(() => {
        if (
            !editorRef.current
        ) {
            return;
        }

        editorRef.current.setOption(
            'mode',
            getLanguageMode(
                language
            )
        );

        clearGhostText();

        editorRef.current.refresh();
    }, [language]);

    // --------------------------------------------------
    // UI
    // --------------------------------------------------

    return (
        <div
            ref={wrapperRef}
            className="editorContainer"
            style={{
                position:
                    'relative',

                width:
                    '100%',

                height:
                    '100%',
            }}
        >
            <div
                className="codeEditor"
                style={{
                    width:
                        '100%',

                    height:
                        '100%',
                }}
            />

            <div
                className="remoteCursorLayer"
            />
        </div>
    );
};

export default Editor;