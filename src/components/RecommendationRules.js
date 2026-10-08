const normalizeLanguage = (language = '') => {
    const value = String(language)
        .toLowerCase()
        .trim();

    if (value.includes('python')) {
        return 'Python';
    }

    if (
        value.includes('javascript') ||
        value === 'js'
    ) {
        return 'JavaScript';
    }

    if (value === 'java') {
        return 'Java';
    }

    if (
        value.includes('cpp') ||
        value.includes('c++')
    ) {
        return 'C++';
    }

    if (
        value === 'c' ||
        value.includes(' c')
    ) {
        return 'C';
    }

    return 'Programming';
};


const getRuleBasedRecommendations = (
    code = '',
    language = ''
) => {
    const recommendations = [];

    const sourceCode = String(code);
    const text = sourceCode.toLowerCase();

    const lang =
        normalizeLanguage(language);


    const addRecommendation = (
        title,
        description,
        category,
        reason,
        priority
    ) => {
        recommendations.push({
            title,
            description,
            category,
            reason,
            priority,
        });
    };


    // ==================================================
    // EMPTY CODE
    // ==================================================

    if (!sourceCode.trim()) {
        addRecommendation(
            'Getting Started',
            'Start by writing a function, loop, data structure, or small programming problem.',
            'Getting Started',
            'The editor is currently empty.',
            1
        );
    }


    // ==================================================
    // LOOPS
    // ==================================================

    const hasForLoop =
        /\bfor\s*\(/.test(sourceCode) ||
        /\bfor\s+\w+\s+in\b/.test(sourceCode);

    const hasWhileLoop =
        /\bwhile\s*\(/.test(sourceCode) ||
        /\bwhile\s+\w+/.test(sourceCode);

    if (
        hasForLoop ||
        hasWhileLoop
    ) {
        addRecommendation(
            'Loop Optimization',
            'Learn how to improve loop efficiency and avoid unnecessary iterations.',
            'Optimization',
            'Your code contains a loop.',
            1
        );
    }


    // ==================================================
    // NESTED LOOPS
    // ==================================================

    const forCount =
        (sourceCode.match(/\bfor\b/g) || [])
            .length;

    const whileCount =
        (sourceCode.match(/\bwhile\b/g) || [])
            .length;

    if (
        forCount >= 2 ||
        whileCount >= 2
    ) {
        addRecommendation(
            'Understanding Nested Loops',
            'Explore nested loops, time complexity, and ways to optimize them.',
            'Algorithm',
            'Multiple loops were detected in your code.',
            2
        );
    }


    // ==================================================
    // ARRAYS
    // ==================================================

    const hasArraySyntax =
        /\[[^\]]*\]/.test(sourceCode);

    const hasArrayKeyword =
        /\barray\b/.test(text);

    const hasTypedArray =
        /\b(int|float|double|char|string)\s+\w+\s*\[/.test(
            sourceCode
        );

    if (
        hasArraySyntax ||
        hasArrayKeyword ||
        hasTypedArray
    ) {
        if (lang === 'Python') {
            addRecommendation(
                'Python Arrays',
                'Learn array and list operations, traversal, searching, and modification.',
                'Data Structure',
                'Your Python code appears to work with arrays or lists.',
                1
            );
        }

        else if (lang === 'JavaScript') {
            addRecommendation(
                'JavaScript Arrays',
                'Learn array operations, traversal, searching, and transformation methods.',
                'Data Structure',
                'Your JavaScript code appears to work with arrays.',
                1
            );
        }

        else if (lang === 'Java') {
            addRecommendation(
                'Java Arrays',
                'Learn array declaration, traversal, searching, and dynamic collections.',
                'Data Structure',
                'Your Java code appears to work with arrays.',
                1
            );
        }

        else if (lang === 'C++') {
            addRecommendation(
                'C++ Arrays',
                'Learn array traversal, indexing, searching, and memory layout.',
                'Data Structure',
                'Your C++ code appears to work with arrays.',
                1
            );
        }
    }


    // ==================================================
    // C++ VECTORS
    // ==================================================

    if (
        lang === 'C++' &&
        (
            /\bstd::vector\s*</.test(text) ||
            /\bvector\s*</.test(text)
        )
    ) {
        addRecommendation(
            'Understanding C++ Vectors',
            'Learn how vectors work and when to use them instead of fixed-size arrays.',
            'Data Structure',
            'Your C++ code uses a vector.',
            1
        );
    }


    // ==================================================
    // STRINGS
    // ==================================================

    const hasStringKeyword =
        /\bstring\b/.test(text);

    const hasQuotedString =
        /(["'`])(?:\\.|(?!\1).)*\1/.test(
            sourceCode
        );

    if (
        hasStringKeyword ||
        hasQuotedString
    ) {
        addRecommendation(
            'String Manipulation',
            'Explore common string operations, searching, splitting, and transformation.',
            'Concept',
            'String-related code was detected.',
            3
        );
    }


    // ==================================================
    // FUNCTIONS
    // ==================================================

    const hasJavaScriptFunction =
        /\bfunction\s+\w+\s*\(/.test(
            sourceCode
        );

    const hasArrowFunction =
        /\b(const|let|var)\s+\w+\s*=\s*(async\s*)?(function|\([^)]*\)|\w+)\s*=>/.test(
            sourceCode
        );

    const hasPythonFunction =
        /\bdef\s+\w+\s*\(/.test(
            sourceCode
        );

    const hasJavaFunction =
        /\b(public|private|protected|static)\s+[\w<>\[\]]+\s+\w+\s*\(/.test(
            sourceCode
        );

    const hasCppFunction =
        /\b(int|void|float|double|bool|char|string)\s+\w+\s*\([^;]*\)\s*\{/.test(
            sourceCode
        );

    if (
        hasJavaScriptFunction ||
        hasArrowFunction ||
        hasPythonFunction ||
        hasJavaFunction ||
        hasCppFunction
    ) {
        addRecommendation(
            'Function Design',
            'Learn about reusable functions, parameters, return values, and clean design.',
            'Concept',
            'Your code contains one or more functions.',
            2
        );
    }


    // ==================================================
    // RECURSION
    // ==================================================

    let hasRecursion = false;

    const functionMatches = [
        ...sourceCode.matchAll(
            /\bfunction\s+(\w+)\s*\(/g
        ),

        ...sourceCode.matchAll(
            /\bdef\s+(\w+)\s*\(/g
        ),
    ];

    for (
        const match of functionMatches
    ) {
        const functionName =
            match[1];

        const functionStart =
            match.index || 0;

        const functionBody =
            sourceCode.slice(
                functionStart
            );

        const callPattern =
            new RegExp(
                `\\b${functionName}\\s*\\(`,
                'g'
            );

        const calls =
            functionBody.match(
                callPattern
            );

        if (
            calls &&
            calls.length >= 2
        ) {
            hasRecursion = true;
            break;
        }
    }

    if (
        hasRecursion ||
        /\brecursive\b/.test(text) ||
        /\brecursion\b/.test(text)
    ) {
        addRecommendation(
            'Understanding Recursion',
            'Explore base cases, recursive calls, and common recursive algorithms.',
            'Algorithm',
            'A possible recursive function was detected.',
            1
        );
    }


    // ==================================================
    // OOP / CLASSES
    // ==================================================

    if (
        /\bclass\s+\w+/.test(sourceCode) ||
        /\bnew\s+\w+\s*\(/.test(sourceCode) ||
        /\bthis\./.test(sourceCode) ||
        /\bself\./.test(sourceCode)
    ) {
        addRecommendation(
            'Object-Oriented Programming',
            'Learn about classes, objects, encapsulation, and reusable program structure.',
            'OOP',
            'Object-oriented programming patterns were detected.',
            2
        );
    }


    // ==================================================
    // SORTING
    // ==================================================

    if (
        /\bsort\s*\(/.test(text) ||
        /\bsorted\s*\(/.test(text) ||
        /\bsort\b/.test(text)
    ) {
        addRecommendation(
            'Sorting Algorithms',
            'Compare common sorting algorithms and understand their time complexity.',
            'Algorithm',
            'Sorting functionality was detected.',
            2
        );
    }


    // ==================================================
    // SEARCHING
    // ==================================================

    if (
        /\bsearch\b/.test(text) ||
        /\bfind\s*\(/.test(text) ||
        /\bbinary\s+search\b/.test(text) ||
        /\bindexof\s*\(/.test(text) ||
        /\bindex\s*\(/.test(text)
    ) {
        addRecommendation(
            'Searching Algorithms',
            'Explore linear search, binary search, and efficient lookup techniques.',
            'Algorithm',
            'Searching-related code was detected.',
            2
        );
    }


    // ==================================================
    // C / C++ POINTERS
    // ==================================================

    if (
        (
            lang === 'C++' ||
            lang === 'C'
        ) &&
        (
            /\*\s*\w+\s*=/.test(sourceCode) ||
            /&\s*\w+/.test(sourceCode) ||
            /\w+\s*\*\s*\w+/.test(sourceCode)
        )
    ) {
        addRecommendation(
            'Understanding Pointers',
            'Learn pointers, references, memory addresses, and safe pointer usage.',
            'Memory',
            'Pointer or reference syntax was detected.',
            2
        );
    }


    // ==================================================
    // DEBUGGING
    // ==================================================

    if (
        /\b(error|exception|bug|debug|undefined|null|nullptr)\b/.test(
            text
        ) ||
        /console\.log\s*\(/.test(
            text
        ) ||
        /\bprint\s*\(/.test(
            text
        )
    ) {
        addRecommendation(
            'Debugging Techniques',
            'Learn systematic debugging, logging, breakpoints, and error tracing.',
            'Debugging',
            'Your code contains debugging or error-related patterns.',
            1
        );
    }


    // ==================================================
    // REMOVE DUPLICATES
    // ==================================================

    const uniqueRecommendations =
        recommendations.filter(
            (
                item,
                index,
                array
            ) =>
                index ===
                array.findIndex(
                    other =>
                        other.title ===
                        item.title
                )
        );


    // ==================================================
    // SORT BY PRIORITY
    // ==================================================

    return uniqueRecommendations
        .sort(
            (a, b) =>
                a.priority -
                b.priority
        )
        .slice(0, 6);
};


export default getRuleBasedRecommendations;