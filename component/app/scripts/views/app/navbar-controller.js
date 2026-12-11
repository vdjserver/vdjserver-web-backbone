//
// navbar-controller.js
// Manages the navigation bar
//
// VDJServer Analysis Portal
// Web Interface
// https://vdjserver.org
//
// Copyright (C) 2020 The University of Texas Southwestern Medical Center
//
// Author: Scott Christley <scott.christley@utsouthwestern.edu>
// Author: Olivia Dorsey <olivia.dorsey@utsouthwestern.edu>
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published
// by the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
//

import Backbone from 'backbone';
import Marionette from 'backbone.marionette';
import Handlebars from 'handlebars';
import { vdj_schema } from 'vdjserver-schema';
// import Router from 'Scripts/routers/router';

// We use a single navigation bar template that is customized by handlebars
import navbar_template from 'Templates/app/navigation-bar.html';
import navbar_message_template from 'Templates/app/message-bar.html';

// This is the navigation bar
var NavigationMessageBarView = Marionette.View.extend({
    template: Handlebars.compile(navbar_message_template),

    initialize: function(parameters) {
        if(parameters.supMessage) this.supMessage = parameters.supMessage;
        if(parameters.message) this.message = parameters.message;
        if(parameters.subMessage) this.subMessage = parameters.subMessage;

        // set banner type. user defined > env alert > env warning
        if(parameters.alertClass)
            this.alertClass = parameters.alertClass;
        else
            if (EnvironmentConfig.agave.maintenance)
                this.alertClass = 'nav-alert';
            else if (EnvironmentConfig.agave.maintenanceWarning)
                this.alertClass = 'nav-warning';
            else
                this.alertClass = 'nav-alert';
    },

    templateContext: function() {
        return {
            alertClass: this.alertClass,
            supMessage: this.supMessage,
            message: this.message,
            subMessage: this.subMessage,
        }
    },
});

var NavigationBarView = Marionette.View.extend({
    template: Handlebars.compile(navbar_template),

    initialize: function(parameters) {
        this.active_token = App.Agave.token().isActive();

        //if (parameters) {
        //}
    },

    templateContext() {
        let login_url = EnvironmentConfig.agave.internal + '/v3/oauth2/authorize?client_id='
            + EnvironmentConfig.vdjApi.clientID + '&redirect_uri=' + EnvironmentConfig.agave.hostname + '/oauth2/callback'
            + '&response_type=code';

        let display_name = App.Agave.token().get('username');
        //Display priority: first and last; first only; last only; username only
        if (App.AppController.userProfile) { //make sure the profile is not null
            let value = App.AppController.userProfile.get('value');
            if (value['firstName'] && value['firstName'].length != 0) {
                display_name = value['firstName'];
                if (value['lastName'] && value['lastName'].length != 0) {
                    display_name = display_name + ' ' + value['lastName'];
                }
            } else if (value['lastName'] && value['lastName'].length != 0) {
                    display_name = value['lastName'];
            }
        }

        let vdj_version = vdj_schema.get_info()['version'];

        return {
            active_token: this.active_token,
            admin_account: App.Agave.token().isAdmin(App.AppController.userProfile),
            display_name: display_name,
            vdj_version: vdj_version,
            location: window.location,
            login_url: login_url,
            login_maintenance: (EnvironmentConfig.agave.maintenance && EnvironmentConfig.agave.maintenanceType.login),
            airrkb_maintenance: (EnvironmentConfig.agave.maintenance && EnvironmentConfig.agave.maintenanceType.airrkb),
            filesys_maintenance: (EnvironmentConfig.agave.maintenance && EnvironmentConfig.agave.maintenanceType.filesys),
        };
    },
});

// Navigation bar controller
//
// This manages the navigation bar
// and after the user logs in
import navregion_template from 'Templates/app/navigation-region.html';
export default Marionette.View.extend({
    template: Handlebars.compile(navregion_template),

    // one region for the navigation bar
    // one region for the announcement/message bar
    // one region for the filter bar
    // one region for the stats bar
    // one region for the button bar
    regions: {
        navigationRegion: '#navbar-region',
        messageRegion: '#navbar-message-region',
        filterRegion: '#navbar-filter-region',
        statsRegion: '#navbar-stats-region',
        buttonRegion: '#navbar-button-region'
    },

    events: {
        'click #logout': 'logout',
        'click #navbar-filter-icon': 'toggleFilterBar',
        'click #navbar-stats-icon': 'toggleStatisticsBar',
        'click #navbar-charts-icon': 'toggleCharts',
        'click .node.clickable': 'updateTable',
    },

    initialize(options) {
        if(EnvironmentConfig.debug.app) console.log('Initialize');
        this.message_controller = null;
        this.filter_controller = null;
        this.filter_show = true;
        this.stats_controller = null;
        this.stats_show = true;
        this.button_controller = null;
        this.button_show = true;
    },

    // base display with just the top nav bar
    showNavigation() {
        this.emptyFilterBar();
        this.emptyStatisticsBar();
        this.emptyButtonsBar();
        this.showChildView('navigationRegion', new NavigationBarView());

        function isValidEmail(email) {
            if (typeof email !== 'string') return false;

            email = email.trim();

            // RFC 5322 compliant regex from https://regex101.com/r/3uvtNl/1
            // .eslintrc.json disables no-useless-escape and produces warning. Escapes are needed.
            const emailRegex = /^((?:[A-Za-z0-9!#$%&'*+\-\/=?^_`{|}~]|(?<=^|\.)"|"(?=$|\.|@)|(?<=".*)[ .](?=.*")|(?<!\.)\.){1,64})(@)((?:[A-Za-z0-9.\-])*(?:[A-Za-z0-9])\.(?:[A-Za-z0-9]){2,})$/;
            

            if(emailRegex.test(email)) {
                if(email.split('@').at(-1).split('.')[0] != "github") {
                    return true
                }
            }
            return false
        }

        if (App.AppController.userProfile) { 
            let value = App.AppController.userProfile.get('value');
            if(!isValidEmail(value['email'])) {
                this.showMessageBar(new NavigationMessageBarView({
                    'supMessage':'Valid eMail Address Needed',
                    'message':'Please update eMail address to continue using services.',
                    'subMessage':'A valid email address is needed to properly communicate between the Admins and the Users.<br>\
                    If using a github account, update email to a non-github associated account.'
                }));
                // if(window.location.pathname != '/account/profile') App.router.accountProfile();
                if(window.location.pathname != '/account/profile') App.router.navigate('account/profile', { trigger: true });
            } else {
                this.emptyMessageBar();
            }
        }

        const maintenance = EnvironmentConfig.agave.maintenance;
        const maintenanceWarning = EnvironmentConfig.agave.maintenanceWarning;
        if (maintenance || maintenanceWarning) {
            var supMessage = EnvironmentConfig.agave.supMessage;
            var message = EnvironmentConfig.agave.message;
            var subMessage = EnvironmentConfig.agave.subMessage;
            if ((maintenance || maintenanceWarning) && (supMessage == 0))
                supMessage = "VDJServer is currently undergoing maintenance.";
            if ((maintenance || maintenanceWarning) && (message == 0))
                message = "Some features may currently not be available.";
            if ((maintenance || maintenanceWarning) && (subMessage == 0))
                subMessage = "Please try again later.";

            this.showMessageBar(new NavigationMessageBarView({
                'supMessage': supMessage,
                'message': message,
                'subMessage': subMessage
            }))
        }
        
    },

    getNavigationRect() {
        let f = document.getElementById("navigation");
        return f.getBoundingClientRect();
    },

    //
    // message bar
    //

    showMessageBar(view) {
        this.showChildView('messageRegion', view);
    },

    emptyMessageBar() {
        this.getRegion('messageRegion').empty();
    },

    //
    // filter bar
    //

    setFilterBar(view, controller, status) {
        this.filter_controller = controller;
        if (view) this.showChildView('filterRegion', view);

        // I'm not a fan of using the router histroy
        if(Backbone.history.getFragment() != 'airrkb/')
            this.setFilterBarStatus(status);
        else
            if (this.getRegion('filterRegion').hasView())
                this.getRegion('filterRegion').$el.show();
            this.setFilterBarIconStatus(status);
            
    },

    emptyFilterBar() {
        this.getRegion('filterRegion').empty();
        this.filter_controller = null;
        this.setFilterBarStatus(false);
    },

    setFilterBarStatus(status) {
        this.filter_show = status;
        if (this.filter_show) {
            if (this.getRegion('filterRegion').hasView())
                this.getRegion('filterRegion').$el.show();

            $("#navbar-filter-icon").removeClass("nav-button-inactive");
            $("#navbar-filter-icon").addClass("nav-button-active");
        } else {
            if (this.getRegion('filterRegion').hasView())
                this.getRegion('filterRegion').$el.hide();

            $("#navbar-filter-icon").removeClass("nav-button-active");
            $("#navbar-filter-icon").addClass("nav-button-inactive");
        }
    },
    
    setFilterBarIconStatus(status) {
        this.filter_show = status;
        if (this.filter_show) {
            $("#navbar-filter-icon").removeClass("nav-button-inactive");
            $("#navbar-filter-icon").addClass("nav-button-active");
        } else {
            $("#navbar-filter-icon").removeClass("nav-button-active");
            $("#navbar-filter-icon").addClass("nav-button-inactive");
        }
    },
    
    toggleFilterBar(e) {
        // toggle only if controller says yes
        e.preventDefault();
        if (this.filter_controller) {
            let status = this.filter_controller.shouldToggleFilterBar();
            if (status) {
                // I'm not a fan of using the router histroy
                if(Backbone.history.getFragment() != 'airrkb/')
                    this.setFilterBarStatus(!this.filter_show);
                else
                    this.setFilterBarIconStatus(!this.filter_show);
                this.filter_controller.didToggleFilterBar(this.filter_show);
            }
        }
    },

    //
    // statistics bar
    //

    setStatisticsBar(view, controller, status) {
        this.stats_controller = controller;
        if (view) this.showChildView('statsRegion', view);
        this.setStatisticsBarStatus(status);
    },

    emptyStatisticsBar() {
        this.getRegion('statsRegion').empty();
        this.stats_controller = null;
        this.setStatisticsBarStatus(false);
    },

    setStatisticsBarStatus(status) {
        this.stats_show = status;
        if (this.stats_show) {
            if (this.getRegion('statsRegion').hasView())
                this.getRegion('statsRegion').$el.show();

            $("#navbar-stats-icon").removeClass("nav-button-inactive");
            $("#navbar-stats-icon").addClass("nav-button-active");
        } else {
            if (this.getRegion('statsRegion').hasView())
                this.getRegion('statsRegion').$el.hide();

            $("#navbar-stats-icon").removeClass("nav-button-active");
            $("#navbar-stats-icon").addClass("nav-button-inactive");
        }
    },

    toggleStatisticsBar(e) {
        // toggle only if controller says yes
        e.preventDefault();
        if (this.stats_controller) {
            let status = this.stats_controller.shouldToggleStatisticsBar();
            if (status) {
                this.setStatisticsBarStatus(!this.stats_show);
                this.stats_controller.didToggleStatisticsBar(this.stats_show);
            }
        }
    },

    updateTable(e) {
        // Updates the airrkb chart
        this.stats_controller.projectView.updateTable(e);
    },

    //
    // button bar
    //

    showButtonsBar(view) {
        this.showChildView('buttonRegion', view);
    },

    emptyButtonsBar() {
        this.getRegion('buttonRegion').empty();
    },


    toggleCharts(e) {
        // toggle only if controller says yes
        e.preventDefault();
        if (this.controller) {
            let status = this.controller.shouldToggleFilterBar();
            if (status) {
                this.setFilterBarStatus(null, !this.navbar_filter);
                this.controller.didToggleFilterBar(this.navbar_filter);
            }
        }
    },

    logout(e) {
        e.preventDefault();

        // route to home page
        App.router.navigate('auth/logout', {trigger: true});
    }
});
