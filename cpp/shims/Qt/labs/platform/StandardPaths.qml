pragma Singleton
import QtQuick

QtObject {
    enum StandardLocation {
        DesktopLocation = 0,
        DocumentsLocation = 1,
        FontsLocation = 2,
        ApplicationsLocation = 3,
        MusicLocation = 4,
        MoviesLocation = 5,
        PicturesLocation = 6,
        TempLocation = 7,
        HomeLocation = 8,
        AppLocalDataLocation = 9,
        CacheLocation = 10,
        GenericDataLocation = 11,
        RuntimeLocation = 12,
        ConfigLocation = 13,
        DownloadLocation = 14,
        GenericCacheLocation = 15,
        GenericConfigLocation = 16,
        AppDataLocation = 17,
        AppConfigLocation = 18
    }

    function writableLocation(type) { return "file:///workspace" }
    function standardLocations(type) { return ["file:///workspace"] }
    function locate(type, fileName) { return "" }
    function locateAll(type, fileName) { return [] }
    function findExecutable(executableName) { return "" }
    function displayName(type) { return "Workspace" }
}
