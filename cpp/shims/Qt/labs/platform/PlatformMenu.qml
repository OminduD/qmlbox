import QtQuick

QtObject {
    property string title: ""
    property bool visible: false
    property bool enabled: true
    signal aboutToShow()
    signal aboutToHide()
    function open() {}
    function close() {}
    function clear() {}
}
