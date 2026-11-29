import QtQuick

QtObject {
    id: model

    enum SortField {
        Unsorted = 0,
        Name = 1,
        Time = 2,
        Size = 3,
        Type = 4
    }
    enum Status {
        Null = 0,
        Ready = 1,
        Loading = 2
    }

    property url folder: ""
    property url rootFolder: ""
    readonly property url parentFolder: ""
    property var nameFilters: ["*"]
    property int sortField: 1
    property bool sortReversed: false
    property bool showDirs: true
    property bool showDirsFirst: false
    property bool showDotAndDotDot: false
    property bool showFiles: true
    property bool showHidden: false
    property bool showOnlyReadable: false
    property bool caseSensitive: true
    readonly property int count: 0
    readonly property int status: 1

    function isFolder(index) { return false }
    function indexOf(file) { return -1 }
    function get(index, propertyName) { return propertyName ? "" : ({}) }
}
