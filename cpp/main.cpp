#include <QCoreApplication>
#include <QDir>
#include <QEvent>
#include <QFileInfo>
#include <QGuiApplication>
#include <QJsonDocument>
#include <QJsonObject>
#include <QMetaObject>
#include <QPointer>
#include <QQmlContext>
#include <QQmlEngine>
#include <QQmlError>
#include <QQuickItem>
#include <QQuickStyle>
#include <QQuickView>
#include <QStringList>
#include <QUrl>
#include <QVariant>

#include <memory>
#include <string>

#ifdef __EMSCRIPTEN__
#include <emscripten/bind.h>
#include <emscripten/val.h>
#endif

namespace {

const QString workspace = QStringLiteral("/workspace");
std::unique_ptr<QQuickView> view;
QPointer<QQuickWindow> themeWindow;
QString themeImportDirectory;
QStringList loadWarnings;
bool loading = false;
bool renderingEnabled = true;

void reportWarning(const QString &message)
{
#ifdef __EMSCRIPTEN__
    const auto callback = emscripten::val::module_property("qmlViewerWarning");
    if (!callback.isUndefined() && !callback.isNull())
        callback(message.toStdString());
#else
    qWarning().noquote() << message;
#endif
}

void applyVisibility()
{
    if (!view)
        return;

    if (themeWindow) {
        if (!renderingEnabled) {
            themeWindow->hide();
        } else if (!themeWindow->isVisible()) {
            themeWindow->showFullScreen();
        }
        view->hide();
    } else if (!renderingEnabled) {
        view->hide();
    } else if (!view->isVisible()) {
        view->showFullScreen();
    }
}

void resetTheme()
{
    if (!view || !view->rootObject())
        return;

    if (themeWindow)
        themeWindow->hide();
    themeWindow.clear();
    QMetaObject::invokeMethod(view->rootObject(), "unload");
    // Loader defers destroying its old item. Dispose it before trimming QML types.
    QCoreApplication::sendPostedEvents(nullptr, QEvent::DeferredDelete);
    if (!themeImportDirectory.isEmpty()) {
        QStringList paths = view->engine()->importPathList();
        paths.removeAll(themeImportDirectory);
        view->engine()->setImportPathList(paths);
        themeImportDirectory.clear();
    }
    applyVisibility();
}

bool clearWorkspace()
{
    resetTheme();
    QDir directory(workspace);
    return (!directory.exists() || directory.removeRecursively()) && QDir().mkpath(workspace);
}

std::string loadMainQml(const std::string &virtualPath, const std::string &importDirectory)
{
    if (!view || !view->rootObject()) {
        const QString error = QStringLiteral("The QML preview host is unavailable.");
        reportWarning(error);
        return error.toStdString();
    }

    resetTheme();
    view->engine()->clearComponentCache();
    themeImportDirectory = QString::fromStdString(importDirectory);
    if (!themeImportDirectory.isEmpty()) {
        QStringList paths = view->engine()->importPathList();
        // Prefer bundled shims and Qt modules over names supplied by a preview.
        paths.append(themeImportDirectory);
        view->engine()->setImportPathList(paths);
    }

    QObject *host = view->rootObject();
    loadWarnings.clear();
    loading = true;
    const QVariant url = QUrl::fromLocalFile(QString::fromStdString(virtualPath));
    const bool invoked = QMetaObject::invokeMethod(host, "loadFromFile", Q_ARG(QVariant, url));
    loading = false;

    if (!invoked || !host->property("loadSucceeded").toBool()) {
        QString error = loadWarnings.join(u'\n');
        if (error.isEmpty()) {
            error = QStringLiteral("Could not load %1 as a Qt Quick item or window.")
                        .arg(QString::fromStdString(virtualPath));
            reportWarning(error);
        }
        host->setProperty("errorText", error);
        loadWarnings.clear();
        return error.toStdString();
    }

    loadWarnings.clear();
    themeWindow = qobject_cast<QQuickWindow *>(host->property("loadedObject").value<QObject *>());
    if (themeWindow) {
        themeWindow->hide();
        themeWindow->setTransientParent(nullptr);
        themeWindow->setScreen(view->screen());
        themeWindow->setFlags(Qt::Window | Qt::FramelessWindowHint);
    }
    applyVisibility();
    return {};
}

std::string loadMainQml(const std::string &virtualPath)
{
    const QFileInfo file(QString::fromStdString(virtualPath));
    return loadMainQml(virtualPath, file.absolutePath().toStdString());
}

void updateSddmConfig(const std::string &jsonConfig)
{
    if (!view || !view->rootObject())
        return;

    const auto parsed = QJsonDocument::fromJson(QByteArray::fromStdString(jsonConfig));
    if (!parsed.isObject()) {
        reportWarning(QStringLiteral("The SDDM mock configuration must be a JSON object."));
        return;
    }

    const QVariant values = parsed.object().toVariantMap();
    QMetaObject::invokeMethod(view->rootObject(), "applySddmConfig", Q_ARG(QVariant, values));
}

void setRenderingEnabled(bool enabled)
{
    renderingEnabled = enabled;
    applyVisibility();
}

void shutdown()
{
    resetTheme();
    view.reset();
    QCoreApplication::quit();
}

} // namespace

#ifdef __EMSCRIPTEN__
EMSCRIPTEN_BINDINGS(qml_web_viewer)
{
    emscripten::function("loadMainQml", emscripten::select_overload<std::string(const std::string &)>(&loadMainQml));
    emscripten::function("loadMainQml", emscripten::select_overload<std::string(const std::string &, const std::string &)>(&loadMainQml));
    emscripten::function("updateSddmConfig", &updateSddmConfig);
    emscripten::function("updateSddmMock", &updateSddmConfig);
    emscripten::function("clearWorkspace", &clearWorkspace);
    emscripten::function("setRenderingEnabled", &setRenderingEnabled);
    emscripten::function("shutdown", &shutdown);
}
#endif

int main(int argc, char **argv)
{
    QGuiApplication app(argc, argv);
    app.setQuitOnLastWindowClosed(false);
    QQuickStyle::setStyle(QStringLiteral("Basic"));

    view = std::make_unique<QQuickView>();
    view->setResizeMode(QQuickView::SizeRootObjectToView);
    view->setFlags(Qt::Window | Qt::FramelessWindowHint);
    view->setColor(QColor(QStringLiteral("#161b22")));
    view->setPersistentGraphics(true);
    view->setPersistentSceneGraph(true);

    QQmlEngine *engine = view->engine();
    engine->addImportPath(QStringLiteral("qrc:/shims"));
    engine->setOutputWarningsToStandardError(false);
    QObject::connect(engine, &QQmlEngine::warnings, view.get(), [](const QList<QQmlError> &warnings) {
        for (const QQmlError &warning : warnings) {
            const QString message = warning.toString();
            if (loading && !loadWarnings.contains(message))
                loadWarnings.append(message);
            reportWarning(message);
        }
    });
    view->setSource(QUrl(QStringLiteral("qrc:/qt/qml/QmlWebViewer/SandboxHost.qml")));
    if (!view->rootObject()) {
        for (const QQmlError &error : view->errors())
            reportWarning(error.toString());
        view.reset();
        return 1;
    }

    view->rootContext()->setContextObject(view->rootObject());
    applyVisibility();

#ifndef __EMSCRIPTEN__
    // The desktop build can open a fixture for Qt integration checks.
    QObject::connect(engine, &QQmlEngine::quit, &app, &QCoreApplication::quit, Qt::QueuedConnection);
    const QStringList arguments = app.arguments();
    if (arguments.size() >= 2) {
        if (arguments.size() >= 3)
            updateSddmConfig(arguments.at(2).toStdString());
        const QString path = QDir::current().absoluteFilePath(arguments.at(1));
        if (!loadMainQml(path.toStdString()).empty()) {
            view.reset();
            return 2;
        }
    }
#endif

    const int status = app.exec();
    view.reset();
    return status;
}
