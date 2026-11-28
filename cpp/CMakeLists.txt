cmake_minimum_required(VERSION 3.21)
project(qml_web_viewer VERSION 0.1.0 LANGUAGES CXX)

find_package(Qt6 6.8 REQUIRED COMPONENTS Core Gui Qml Quick QuickControls2 Svg)
qt_standard_project_setup(REQUIRES 6.8)

qt_add_executable(qml_engine main.cpp)
target_compile_features(qml_engine PRIVATE cxx_std_17)
target_link_libraries(qml_engine PRIVATE
    Qt6::Core Qt6::Gui Qt6::Qml Qt6::Quick Qt6::QuickControls2 Qt6::Svg
)

qt_add_qml_module(qml_engine
    URI QmlWebViewer
    RESOURCE_PREFIX "/qt/qml"
    NO_CACHEGEN
    QML_FILES SandboxHost.qml SupportedImports.qml
)

file(GLOB_RECURSE SHIM_FILES CONFIGURE_DEPENDS RELATIVE "${CMAKE_CURRENT_SOURCE_DIR}" shims/*)
qt_add_resources(qml_engine "wasm_shims"
    PREFIX "/"
    FILES ${SHIM_FILES}
)

if(EMSCRIPTEN)
    if(QT_FEATURE_thread)
        message(FATAL_ERROR "Use the Qt wasm_singlethread kit for qml-web-viewer.")
    endif()
    target_compile_options(qml_engine PRIVATE -Oz)
    target_link_options(qml_engine PRIVATE -Oz -lembind "-sFORCE_FILESYSTEM=1")
    set_property(TARGET qml_engine APPEND PROPERTY QT_WASM_EXTRA_EXPORTED_METHODS FS)

    if(TARGET Qt6::QSvgPlugin)
        qt_import_plugins(qml_engine INCLUDE Qt6::QSvgPlugin)
    endif()

    install(FILES
        "${CMAKE_CURRENT_BINARY_DIR}/qtloader.js"
        "${CMAKE_CURRENT_BINARY_DIR}/qml_engine.js"
        "${CMAKE_CURRENT_BINARY_DIR}/qml_engine.wasm"
        DESTINATION .
    )
endif()
