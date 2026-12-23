@flow:PUB-COL-PROFILE-360 @role:public @ui-verified
Feature: Open the campus 360° tour
  As a visitor I want to look around the campus on a map so that I can picture where it is.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Visitor opens the 360° tour
    When I choose the "360° View" tab
    Then I see "Campus 360°"
    And I see "Explore the campus on Google Street View. Imagery is owned by Google and may predate recent construction."
    And the street view image of the campus is shown
    And I see the buttons "Map" and "Expand"

  Scenario: Visitor expands the tour
    When I choose "Expand"
    Then the tour opens full screen
    And choosing "Close" returns to the profile

  Scenario: College has no tour
    Given the college has not published a 360° tour
    Then the "360° View" tab is not shown
    And the rest of the profile still works
