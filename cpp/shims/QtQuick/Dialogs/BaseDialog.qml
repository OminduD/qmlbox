import QtQuick

Item {
    id: dialog
    visible: false

    property string title: ""
    property string text: ""
    property string informativeText: ""
    property string detailedText: ""
    property url fileUrl: ""
    property var fileUrls: []
    property url selectedFile: ""
    property var selectedFiles: []
    property url folder: ""
    property url currentFolder: ""
    property var nameFilters: []
    property string selectedNameFilter: ""
    property color color: "#000000"
    property color selectedColor: "#000000"
    property color currentColor: "#000000"
    property font font
    property font selectedFont
    property font currentFont
    property int standardButtons: 0
    property int buttons: 0
    property bool selectMultiple: false
    property bool selectFolder: false
    property bool selectExisting: true
    property bool modal: true
    property var contentItem: null

    signal accepted()
    signal rejected()
    signal discard()
    signal help()
    signal reset()
    signal yes()
    signal no()
    signal apply()

    function open() {}
    function close() { visible = false }
    function accept() { visible = false; accepted() }
    function reject() { visible = false; rejected() }
}
