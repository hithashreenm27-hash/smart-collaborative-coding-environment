import React, { useMemo, useState } from 'react';
import getRuleBasedRecommendations from './RecommendationRules';

const learningContent = {
    'Loop Optimization': {
        explanation:
            'Loops repeat a block of code. Efficient loops avoid unnecessary work and can make programs faster.',
        example: `for (let i = 0; i < numbers.length; i++) {
    console.log(numbers[i]);
}`,
        tip:
            'Avoid repeating expensive operations inside a loop when the result can be calculated once outside it.'
    },

    'Understanding Nested Loops': {
        explanation:
            'A nested loop is a loop inside another loop. They are useful for working with matrices, grids, and combinations.',
        example: `for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
        console.log(i, j);
    }
}`,
        tip:
            'Two loops that each run n times can result in approximately O(n²) operations.'
    },

    'Python Arrays': {
        explanation:
            'Python lists store multiple values and support indexing, iteration, searching, and modification.',
        example: `numbers = [10, 20, 30]

for number in numbers:
    print(number)`,
        tip:
            'Use list operations such as append, remove, sort, and slicing when working with collections.'
    },

    'JavaScript Arrays': {
        explanation:
            'JavaScript arrays store ordered collections and provide useful methods for transforming and searching data.',
        example: `const numbers = [1, 2, 3, 4];

const doubled = numbers.map(
    number => number * 2
);`,
        tip:
            'Learn map, filter, find, reduce, and forEach for common array operations.'
    },

    'Java Arrays': {
        explanation:
            'Java arrays store a fixed-size collection of values of the same type.',
        example: `int[] numbers = {1, 2, 3, 4};

for (int number : numbers) {
    System.out.println(number);
}`,
        tip:
            'Use ArrayList when you need a dynamically growing collection.'
    },

    'C++ Arrays': {
        explanation:
            'C++ arrays store multiple values of the same type in contiguous memory.',
        example: `int numbers[] = {10, 20, 30};

for (int i = 0; i < 3; i++) {
    std::cout << numbers[i];
}`,
        tip:
            'For dynamic collections, consider using std::vector.'
    },

    'Understanding C++ Vectors': {
        explanation:
            'std::vector is a dynamic array provided by the C++ standard library. It can grow and shrink as needed.',
        example: `std::vector<int> numbers;

numbers.push_back(10);
numbers.push_back(20);

std::cout << numbers[0];`,
        tip:
            'Vectors are usually more flexible than fixed-size C++ arrays.'
    },

    'String Manipulation': {
        explanation:
            'String manipulation involves creating, searching, modifying, splitting, and combining text.',
        example: `const name = "Hello World";

console.log(name.length);
console.log(name.toUpperCase());`,
        tip:
            'Learn the string methods provided by your programming language before implementing common operations manually.'
    },

    'Function Design': {
        explanation:
            'Functions divide a program into reusable pieces. Good functions generally have a clear responsibility.',
        example: `function add(a, b) {
    return a + b;
}

const result = add(10, 20);`,
        tip:
            'Keep functions focused and use meaningful parameter and return values.'
    },

    'Understanding Recursion': {
        explanation:
            'Recursion occurs when a function calls itself. Every recursive solution needs a condition that stops the recursion.',
        example: `function factorial(n) {
    if (n === 0) {
        return 1;
    }

    return n * factorial(n - 1);
}`,
        tip:
            'Always identify the base case before writing the recursive call.'
    },

    'Object-Oriented Programming': {
        explanation:
            'Object-oriented programming organizes software around objects that contain data and behavior.',
        example: `class Student {
    constructor(name) {
        this.name = name;
    }

    greet() {
        return "Hello " + this.name;
    }
}`,
        tip:
            'Learn classes, objects, encapsulation, inheritance, and polymorphism.'
    },

    'Sorting Algorithms': {
        explanation:
            'Sorting algorithms arrange data in a particular order. Different algorithms have different performance characteristics.',
        example: `const numbers = [5, 2, 8, 1];

numbers.sort((a, b) => a - b);`,
        tip:
            'Understand the difference between simple algorithms such as bubble sort and efficient algorithms such as merge sort.'
    },

    'Searching Algorithms': {
        explanation:
            'Searching algorithms locate a particular value in a collection of data.',
        example: `const numbers = [10, 20, 30, 40];

const index = numbers.indexOf(30);`,
        tip:
            'Binary search can reduce search time to O(log n) when the data is sorted.'
    },

    'Understanding Pointers': {
        explanation:
            'Pointers store memory addresses. They are important in C and C++ for working directly with memory.',
        example: `int value = 10;
int* ptr = &value;

std::cout << *ptr;`,
        tip:
            'Understand addresses, dereferencing, pointers, and references before using complex pointer structures.'
    },

    'Debugging Techniques': {
        explanation:
            'Debugging is the process of finding and fixing problems in a program.',
        example: `console.log("Value:", value);

if (value === undefined) {
    console.log("Value is undefined");
}`,
        tip:
            'Use logs, breakpoints, error messages, and small tests to isolate problems.'
    },

    'Getting Started': {
        explanation:
            'Start with a small programming problem and gradually build the solution.',
        example: `function add(a, b) {
    return a + b;
}

console.log(add(2, 3));`,
        tip:
            'Start small, test frequently, and build your program one piece at a time.'
    }
};


const RecommendationPanel = ({ code, language }) => {

    const [selectedRecommendation, setSelectedRecommendation] =
        useState(null);

    const recommendations = useMemo(() => {
        return getRuleBasedRecommendations(code, language);
    }, [code, language]);


    const selectedContent =
        selectedRecommendation
            ? learningContent[selectedRecommendation.title] || {
                explanation:
                    selectedRecommendation.description,
                example:
                    '// Example based on this recommendation',
                tip:
                    selectedRecommendation.reason
            }
            : null;


    return (
        <div className="recommendationPanel">

            <div className="recommendationHeader">
                <div>
                    <h3>Recommended for you</h3>
                    <p>Based on your current code</p>
                </div>
            </div>


            <div className="recommendationList">

                {recommendations.length === 0 ? (

                    <div className="noRecommendations">
                        <span>✦</span>

                        <p>
                            Keep coding and recommendations
                            will appear here.
                        </p>
                    </div>

                ) : (

                    recommendations.map((item, index) => (

                        <div
                            className="recommendationCard"
                            key={`${item.title}-${index}`}
                        >

                            <div className="recommendationCardTop">

                                <span className="recommendationCategory">
                                    {item.category}
                                </span>

                            </div>


                            <h4>
                                {item.title}
                            </h4>


                            <p className="recommendationDescription">
                                {item.description}
                            </p>


                            <p className="recommendationReason">
                                <strong>Why:</strong>{' '}
                                {item.reason}
                            </p>


                            <button
                                className="recommendationAction"
                                onClick={() =>
                                    setSelectedRecommendation(item)
                                }
                            >
                                Learn More →
                            </button>

                        </div>

                    ))

                )}

            </div>


            {selectedRecommendation && selectedContent && (

                <div className="learningOverlay">

                    <div className="learningModal">

                        <button
                            className="learningClose"
                            onClick={() =>
                                setSelectedRecommendation(null)
                            }
                            aria-label="Close"
                        >
                            ×
                        </button>


                        <span className="learningCategory">
                            {selectedRecommendation.category}
                        </span>


                        <h2>
                            {selectedRecommendation.title}
                        </h2>


                        <p className="learningExplanation">
                            {selectedContent.explanation}
                        </p>


                        <h4>Example</h4>

                        <pre className="learningCode">
                            <code>
                                {selectedContent.example}
                            </code>
                        </pre>


                        <div className="learningTip">
                            <strong>Tip:</strong>{' '}
                            {selectedContent.tip}
                        </div>

                    </div>

                </div>

            )}

        </div>
    );
};


export default RecommendationPanel;