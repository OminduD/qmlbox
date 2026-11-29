import QtQuick

QtObject {
    property bool visible: false
    property string tooltip: ""
    property url iconSource: ""
    property string iconName: ""
    property var menu: null
    signal activated(int reason)
    signal messageClicked()
    function show() {}
    function hide() {}
    function showMessage(title, msg) {}
}
