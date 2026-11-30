import QtQuick
import QtQuick.Controls
import QtQml.Models

FocusScope {
    id: host
    focus: true

    property string errorText: ""
    property string scaleMode: "auto"
    property bool isSddmTheme: false
    property real minDesignWidth: 1280
    property real minDesignHeight: 720
    readonly property real effectiveMinWidth: (scaleMode === "fit" || (scaleMode === "auto" && isSddmTheme)) ? minDesignWidth : 0
    readonly property real effectiveMinHeight: (scaleMode === "fit" || (scaleMode === "auto" && isSddmTheme)) ? minDesignHeight : 0
    readonly property real stageScale: {
        if (scaleMode === "none" || host.width <= 0 || host.height <= 0) return 1.0
        if (effectiveMinWidth <= 0 && effectiveMinHeight <= 0) return 1.0
        const sx = effectiveMinWidth > 0 ? host.width / effectiveMinWidth : 1.0
        const sy = effectiveMinHeight > 0 ? host.height / effectiveMinHeight : 1.0
        return Math.min(1.0, sx, sy)
    }
    readonly property bool loadSucceeded: themeLoader.status === Loader.Ready
    readonly property QtObject loadedObject: themeLoader.item

    property var sddm: QtObject {
        property string hostName: "qml-preview"
        property bool canPowerOff: true
        property bool canReboot: true
        property bool canSuspend: true
        property bool canHibernate: false
        property bool canHybridSleep: false
        property bool canSwitchUser: false
        property bool canLogout: false
        property bool canLogOut: false
        property bool loginSucceeds: false
        property string currentUser: ""
        property string currentSession: ""

        signal loginFailed()
        signal loginSucceeded()
        signal informationMessage(string message)
        signal errorMessage(string message)

        function login(user, password, session) {
            currentUser = user ?? currentUser
            currentSession = session ?? currentSession
            if (loginSucceeds)
                loginSucceeded()
            else
                loginFailed()
        }

        function powerOff() { if (canPowerOff) informationMessage(qsTr("Mock power off")) }
        function reboot() { if (canReboot) informationMessage(qsTr("Mock restart")) }
        function suspend() { if (canSuspend) informationMessage(qsTr("Mock suspend")) }
        function hibernate() { if (canHibernate) informationMessage(qsTr("Mock hibernate")) }
        function hybridSleep() { if (canHybridSleep) informationMessage(qsTr("Mock hybrid sleep")) }
        function switchUser() { if (canSwitchUser) informationMessage(qsTr("Mock switch user")) }
        function switchToUser(user) { if (canSwitchUser) informationMessage(qsTr("Mock switch user: ") + (user ?? "")) }
    }

    property ListModel userModel: ListModel {
        enum Roles {
            NameRole = 257,
            RealNameRole = 258,
            HomeDirRole = 259,
            IconRole = 260,
            NeedsPasswordRole = 261
        }
        property int lastIndex: -1
        readonly property string lastUser: lastIndex >= 0 && lastIndex < count ? get(lastIndex).name : ""
        readonly property string lastUserName: lastUser
        readonly property bool containsAllUsers: true
        readonly property int disableAvatarsThreshold: 7

        function rowCount(parentIndex) { return count }
        function columnCount(parentIndex) { return 1 }
        function hasChildren(parentIndex) { return false }
        function parent(childIndex) { return { row: -1, column: -1, valid: false } }
        function roleNames() { return ({ 257: "name", 258: "realName", 259: "homeDir", 260: "icon", 261: "needsPassword" }) }
        function setCurrentIndex(i) { lastIndex = i }
        function reset() {}

        function index(row, column) {
            return { row: row, column: column ?? 0, valid: row >= 0 && row < count }
        }

        function data(modelIndex, role) {
            if (!modelIndex || modelIndex.row < 0 || modelIndex.row >= count) return ""
            const item = get(modelIndex.row)
            if (role === 258) return item.realName ?? item.name ?? ""
            if (role === 259) return item.homeDir ?? ""
            if (role === 260 || role === 0x0107 || role === 1) return item.icon || ""
            if (role === 261) return item.needsPassword ?? true
            if (role === 262) return item.uid ?? 1000
            return item.name ?? ""
        }
    }

    property ListModel sessionModel: ListModel {
        enum Roles {
            FileRole = 257,
            NameRole = 258,
            ExecRole = 259,
            CommentRole = 260
        }
        property int lastIndex: -1
        readonly property string lastSession: lastIndex >= 0 && lastIndex < count ? get(lastIndex).name : ""

        function rowCount(parentIndex) { return count }
        function columnCount(parentIndex) { return 1 }
        function hasChildren(parentIndex) { return false }
        function parent(childIndex) { return { row: -1, column: -1, valid: false } }
        function roleNames() { return ({ 257: "file", 258: "name", 259: "exec", 260: "comment" }) }
        function setCurrentIndex(i) { lastIndex = i }
        function reset() {}

        function index(row, column) {
            return { row: row, column: column ?? 0, valid: row >= 0 && row < count }
        }

        function data(modelIndex, role) {
            if (!modelIndex || modelIndex.row < 0 || modelIndex.row >= count) return ""
            const item = get(modelIndex.row)
            if (role === 257) return item.file ?? item.name ?? ""
            if (role === 259) return item.exec ?? ""
            if (role === 260) return item.comment ?? ""
            return item.name ?? ""
        }
    }

    property var config: configObject({})
    property QtObject keyboard: QtObject {
        readonly property bool enabled: false
        property bool capsLock: false
        property bool numLock: false
        property bool scrollLock: false
        property int currentLayout: 0
        readonly property list<QtObject> layouts: [
            QtObject {
                property string shortName: "us"
                property string longName: "English (US)"
            }
        ]
        signal layoutChanged()
        function toggleCapsLock() { capsLock = !capsLock }
        function toggleNumLock() { numLock = !numLock }
    }
    readonly property bool primaryScreen: true
    property QtObject screenModel: QtObject {
        readonly property int primary: 0
        readonly property int count: 1
        function rowCount(parentIndex) { return count }
        function columnCount(parentIndex) { return 1 }
        function index(row, column) { return { row: row, column: column ?? 0, valid: row >= 0 && row < count } }
        function reset() {}
        function geometry(index) { return Qt.rect(0, 0, themeStage.width, themeStage.height) }
    }

    function configObject(values) {
        const result = Object.create(null)
        for (const key of Object.keys(values))
            result[key] = values[key]

        result.stringValue = function(key) {
            return Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : ""
        }
        result.intValue = function(key) {
            const value = Number(values[key])
            return Number.isFinite(value) ? Math.trunc(value) : 0
        }
        result.realValue = function(key) {
            const value = Number(values[key])
            return Number.isFinite(value) ? value : 0
        }
        result.boolValue = function(key) {
            const value = String(values[key] ?? "").toLowerCase()
            return value !== "" && value !== "0" && value !== "false"
        }
        result.value = function(key, fallback) {
            return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : fallback
        }
        result.contains = function(key) {
            return Object.prototype.hasOwnProperty.call(values, key)
        }
        result.keys = function() {
            return Object.keys(values)
        }
        if (!Object.prototype.hasOwnProperty.call(result, "background"))
            result.background = ""
        if (!Object.prototype.hasOwnProperty.call(result, "defaultBackground"))
            result.defaultBackground = result.background
        return result
    }

    function applySddmConfig(values) {
        sddm.hostName = values.hostName ?? "qml-preview"
        sddm.canPowerOff = values.canPowerOff ?? true
        sddm.canReboot = values.canReboot ?? true
        sddm.canSuspend = values.canSuspend ?? true
        sddm.canHibernate = values.canHibernate ?? false
        sddm.canHybridSleep = values.canHybridSleep ?? false
        sddm.canSwitchUser = values.canSwitchUser ?? false
        sddm.loginSucceeds = values.loginSucceeds ?? false
        if (typeof values.isSddmTheme === "boolean")
            isSddmTheme = values.isSddmTheme
        if (typeof values.scaleMode === "string")
            scaleMode = values.scaleMode
        config = configObject(values.config ?? {})

        userModel.lastIndex = -1
        userModel.clear()
        for (const user of (values.users ?? [])) {
            userModel.append({
                name: user.name,
                realName: user.realName ?? user.name,
                homeDir: user.homeDir ?? ("/home/" + user.name),
                icon: user.icon ?? "",
                uid: user.uid ?? 1000,
                needsPassword: user.needsPassword ?? true
            })
        }
        userModel.lastIndex = Math.max(-1, Math.min(userModel.count - 1, values.lastUserIndex ?? 0))

        sessionModel.lastIndex = -1
        sessionModel.clear()
        for (const session of (values.sessions ?? [])) {
            sessionModel.append({
                name: session.name,
                file: session.file ?? "",
                type: session.type ?? "",
                exec: session.exec ?? "",
                comment: session.comment ?? ""
            })
        }
        sessionModel.lastIndex = Math.max(-1, Math.min(sessionModel.count - 1, values.lastSessionIndex ?? 0))
    }

    function unload() {
        themeLoader.source = ""
        errorText = ""
    }

    function loadFromFile(url) {
        unload()
        themeLoader.source = url
    }

    Item {
        id: themeStage
        x: 0
        y: 0
        width: Math.max(1, host.width / host.stageScale)
        height: Math.max(1, host.height / host.stageScale)
        transformOrigin: Item.TopLeft
        scale: host.stageScale

        Loader {
            id: themeLoader
            anchors.fill: parent
            focus: true
            asynchronous: false
            onLoaded: {
                if (host.isSddmTheme && host.scaleMode !== "none" && item && "anchors" in item)
                    item.anchors.fill = themeLoader
            }
        }
    }

    Rectangle {
        id: overlay
        anchors.fill: parent
        visible: host.errorText.length > 0
        color: "#161b22"

        Column {
            anchors.centerIn: parent
            width: Math.max(1, Math.min(parent.width - 32, 540))
            spacing: 12

            Label {
                text: qsTr("QML preview failed")
                color: "#f0f6fc"
                font.pixelSize: 19
                font.bold: true
            }

            ScrollView {
                width: parent.width
                height: Math.max(30, Math.min(errorLabel.implicitHeight + 8, overlay.height - 120))
                contentWidth: availableWidth
                clip: true

                Label {
                    id: errorLabel
                    width: parent ? parent.width : 0
                    text: host.errorText
                    textFormat: Text.PlainText
                    wrapMode: Text.WrapAnywhere
                    color: "#ff9b95"
                }
            }

            Button {
                text: qsTr("Dismiss")
                onClicked: host.errorText = ""
            }
        }
    }
}
