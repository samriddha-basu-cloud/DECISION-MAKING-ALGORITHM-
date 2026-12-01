QT  += core gui

greaterThan(QT_MAJOR_VERSION, 4): QT += widgets

DEFINES += QT_DEPRECATED_WARNINGS
INCLUDEPATH += $$PWD

SOURCES += \
    $$PWD/graphLayout.cpp \
    $$PWD/mainwindow.cpp \
    $$PWD/qgraphicsedgeitem.cpp \
    $$PWD/qgraphicsnodeitem.cpp \
    $$PWD/scene.cpp \
    $$PWD/spring.cpp \
    $$PWD/view.cpp

HEADERS += \
    $$PWD/graphLayout.h \
    $$PWD/mainwindow.h \
    $$PWD/qgraphicsedgeitem.h \
    $$PWD/qgraphicsnodeitem.h \
    $$PWD/scene.h \
    $$PWD/spring.h \
    $$PWD/view.h

FORMS += $$PWD/mainwindow.ui

