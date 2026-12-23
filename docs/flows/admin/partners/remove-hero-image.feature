@flow:ADM-HERO-REMOVE @role:admin @ui-verified
Feature: Remove the landing hero image
  As a Super Admin I want to remove the custom hero image so that the landing page falls back to the default hero.

  Background:
    Given I am signed in as a Super Admin and I open the "Landing Page" tab of the Admin console

  Scenario: Admin removes the hero image
    Given a custom hero image is in use
    When I choose "Remove landing hero image" and confirm
    Then the button shows "Removing…" while it saves
    And I see "Hero image removed."
    And the page shows "Using default"

  Scenario: Removal fails
    Given the hero image cannot be removed
    Then I see "Could not remove hero image."
    And the current hero stays
