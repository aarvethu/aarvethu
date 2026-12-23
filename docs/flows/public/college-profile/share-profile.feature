@flow:PUB-COL-PROFILE-SHARE @role:public @ui-verified
Feature: Share a college profile
  As a visitor I want to share a profile link so that a parent or friend can read the same page.

  Background:
    Given I am signed out and I open a college profile from the search results

  Scenario: Visitor shares the profile
    When I choose "Share" next to the breadcrumb
    Then my device share sheet opens with the college name and the profile link

  Scenario: Device has no share sheet
    Given my device cannot open a share sheet
    When I choose "Share"
    Then the profile link is copied
    And I see "Profile link copied."

  Scenario: Visitor cancels the share
    When I close the share sheet without sharing
    Then the profile stays open
    And nothing is copied or sent
