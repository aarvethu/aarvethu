@flow:ADM-SPONSOR-VIEW @role:admin @ui-verified
Feature: Review sponsorship campaigns
  As a Super Admin I want to see the sponsorship campaigns colleges have submitted so that I can moderate them.

  Background:
    Given I am signed in as a Super Admin and I open the "Sponsor Campaigns" tab of the Admin console

  Scenario: Admin sees campaigns waiting for review
    Then I see the campaigns in review
    And each campaign shows its college, placement, "budget", "spent" and "cr / click"

  Scenario: Nothing is waiting
    Given no campaigns are in review
    Then I see "Queue clear" with "New college campaigns appear here for review."

  Scenario: Admin switches the list filter
    When I show all campaigns
    Then I see campaigns in every state, including "In review", live and "Rejected"
