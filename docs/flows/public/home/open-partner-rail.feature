@flow:PUB-HOME-RAIL-CLICK @role:public @ui-verified
Feature: Open a partner's website from the rail
  As a visitor I want to open a partner tile so that I can visit that partner website.

  Background:
    Given I am signed out and I open the landing page

  Scenario: Visitor opens a partner tile
    When I scroll to the partner rails
    And I choose a partner tile
    Then the partner website opens in a new tab
    And the landing page stays open in my current tab

  Scenario: Visitor scrolls the rail
    When the rail has more tiles than fit
    Then I see the arrow controls "Scroll left" and "Scroll right"
    And choosing an arrow moves the rail one step

  Scenario: Signed-in visitor still sees the partner tiles
    Given I am signed in as a student
    When I open the landing page
    Then I see the same partner rails and tiles
